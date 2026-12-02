import { prisma } from "@/lib/db";
import { run, ok, readJson, fail } from "@/lib/broadcast/http";
import { campaignStats, deleteDraft, updateCampaign } from "@/lib/broadcast/service";
import { z } from "zod";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  return run(async () => {
    const c = await prisma.emailCampaign.findUnique({ where: { id: params.id }, include: { senderIdentity: { select: { id: true, label: true, fromName: true, fromEmail: true, verifiedAt: true } } } });
    if (!c) return fail("Campaign not found.", 404);
    const { htmlSnapshot, textSnapshot, ...rest } = c;
    const stats = await campaignStats(c.id);
    const events = await prisma.emailDeliveryEvent.findMany({ where: { campaignId: c.id, type: { in: ["CAMPAIGN_CANCELLED", "AUTH_FAILED", "BOUNCED", "FAILED", "UNCERTAIN"] } }, orderBy: { createdAt: "desc" }, take: 8, select: { type: true, detail: true, createdAt: true } });
    return ok({ campaign: { ...rest, hasSnapshot: !!htmlSnapshot, locked: !["DRAFT"].includes(c.status) }, stats, events });
  });
}

const patchSchema = z.object({
  name: z.string().max(120).optional(), subject: z.string().max(200).optional(), previewText: z.string().max(200).nullable().optional(),
  senderIdentityId: z.string().max(40).nullable().optional(), replyTo: z.string().max(254).nullable().optional(),
  content: z.unknown().optional(), audience: z.unknown().optional(), category: z.string().max(40).optional(), trackClicks: z.boolean().optional(),
});

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  return run(async (session) => {
    const body = patchSchema.parse(await readJson(req));
    const c = await updateCampaign(session.adminUserId, params.id, body);
    return ok({ id: c.id, updatedAt: c.updatedAt });
  });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  return run(async (session) => {
    await deleteDraft(session.adminUserId, params.id);
    return ok({ ok: true });
  });
}
