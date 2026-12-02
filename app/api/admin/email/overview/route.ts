import { prisma } from "@/lib/db";
import { run, ok } from "@/lib/broadcast/http";
import { resolveAudience } from "@/lib/broadcast/audience";
import { getLimits } from "@/lib/broadcast/config";
import { getTransport } from "@/lib/broadcast/transport";

export const dynamic = "force-dynamic";

export async function GET() {
  return run(async () => {
    const since = new Date(Date.now() - 86_400_000);
    const hourAgo = new Date(Date.now() - 3_600_000);
    const [subs, unsubscribed, suppressed, byStatus, sentTotal, failedTotal, bouncedTotal, scheduled, last24, lastHour, limits, senders] = await Promise.all([
      prisma.emailSubscription.count({ where: { status: "SUBSCRIBED" } }),
      prisma.emailSubscription.count({ where: { status: "UNSUBSCRIBED" } }),
      prisma.emailSuppression.count(),
      prisma.emailCampaignRecipient.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.emailCampaignRecipient.count({ where: { status: { in: ["ACCEPTED", "UNCERTAIN"] } } }),
      prisma.emailCampaignRecipient.count({ where: { status: { in: ["FAILED", "BOUNCED"] } } }),
      prisma.emailCampaignRecipient.count({ where: { status: "BOUNCED" } }),
      prisma.emailCampaign.count({ where: { status: "SCHEDULED" } }),
      prisma.emailCampaignRecipient.count({ where: { sentAt: { gte: since } } }),
      prisma.emailCampaignRecipient.count({ where: { sentAt: { gte: hourAgo } } }),
      getLimits(),
      prisma.emailSenderIdentity.count({ where: { active: true, verifiedAt: { not: null } } }),
    ]);
    // "Eligible" = subscribers who could receive mail now (consent present, not suppressed).
    const eligible = await resolveAudience({ subscribers: { mode: "all" }, consent: {} });
    const attempted = sentTotal + failedTotal;
    const transport = getTransport();
    return ok({
      totalSubscribers: subs, eligibleRecipients: eligible.eligible, emailsSent: sentTotal,
      // Delivery confirmation is only available from providers with feedback loops; SMTP acceptance is not delivery.
      delivered: null, failed: failedTotal, bounceRate: attempted ? bouncedTotal / attempted : 0, unsubscribed, suppressed, scheduled,
      statusCounts: Object.fromEntries(byStatus.map((g) => [g.status, g._count._all])),
      throughput: { last24h: last24, lastHour, perHour: limits.emailsPerHour, perDay: limits.emailsPerDay },
      health: { smtpConfigured: transport.isConfigured(), verifiedSenders: senders },
    });
  });
}
