import { prisma } from "@/lib/db";
import { run, ok } from "@/lib/broadcast/http";

export const dynamic = "force-dynamic";

/**
 * Real counts from stored events only. "SMTP accepted" means the receiving server took the message; it is not proof of inbox delivery.
 * Clicks are only recorded when click tracking is enabled and can include security scanners, so they are not proof of human engagement.
 */
export async function GET(req: Request) {
  return run(async () => {
    const campaignId = new URL(req.url).searchParams.get("campaignId") || undefined;
    const where = campaignId ? { campaignId } : {};
    const [types, recent, campaigns] = await Promise.all([
      prisma.emailDeliveryEvent.groupBy({ by: ["type"], where, _count: { _all: true } }),
      prisma.emailDeliveryEvent.findMany({ where: { ...where, type: { in: ["BOUNCED", "FAILED", "DEFERRED", "UNCERTAIN", "AUTH_FAILED", "UNSUBSCRIBED"] } }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, type: true, detail: true, createdAt: true, campaignId: true, recipient: { select: { email: true } } } }),
      prisma.emailCampaign.findMany({ where: { status: { in: ["COMPLETED", "PARTIALLY_FAILED", "FAILED", "SENDING", "PAUSED"] } }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, name: true, status: true, recipientCount: true, trackClicks: true, createdAt: true } }),
    ]);
    const counts = Object.fromEntries(types.map((t) => [t.type, t._count._all]));
    const perCampaign = await Promise.all(
      campaigns.map(async (c) => {
        const g = await prisma.emailCampaignRecipient.groupBy({ by: ["status"], where: { campaignId: c.id }, _count: { _all: true } });
        const n = (s: string) => g.find((x) => x.status === s)?._count._all ?? 0;
        const [clicks, unsubs] = await Promise.all([prisma.emailDeliveryEvent.count({ where: { campaignId: c.id, type: "CLICKED" } }), prisma.emailDeliveryEvent.count({ where: { campaignId: c.id, type: "UNSUBSCRIBED" } })]);
        return { ...c, accepted: n("ACCEPTED"), failed: n("FAILED"), bounced: n("BOUNCED"), skipped: n("SKIPPED"), uncertain: n("UNCERTAIN"), pending: n("PENDING") + n("DEFERRED") + n("PROCESSING"), clicks, unsubscribes: unsubs };
      })
    );
    return ok({ counts, recent, campaigns: perCampaign, notes: { delivered: "Delivery confirmation requires a provider with delivery feedback. SMTP acceptance is shown instead and is not proof of inbox placement." } });
  });
}
