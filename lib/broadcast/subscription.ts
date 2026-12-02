import { prisma } from "@/lib/db";

/** Unsubscribes the holder of a subscription token and suppresses the address. Idempotent. */
export async function applyUnsubscribe(token: string): Promise<boolean> {
  if (!token || token.length > 128) return false;
  const sub = await prisma.emailSubscription.findUnique({ where: { token } });
  if (!sub) return false;
  if (sub.status !== "UNSUBSCRIBED") {
    await prisma.emailSubscription.update({ where: { id: sub.id }, data: { status: "UNSUBSCRIBED", unsubscribedAt: new Date() } });
    await prisma.emailSuppression.upsert({ where: { email: sub.email }, create: { email: sub.email, reason: "UNSUBSCRIBE" }, update: {} });
    const last = await prisma.emailCampaignRecipient.findFirst({ where: { email: sub.email, status: { in: ["ACCEPTED", "UNCERTAIN"] } }, orderBy: { sentAt: "desc" }, select: { id: true, campaignId: true } });
    if (last) await prisma.emailDeliveryEvent.create({ data: { campaignId: last.campaignId, recipientId: last.id, type: "UNSUBSCRIBED" } });
    // Still-pending sends to this address in any campaign are cancelled right away (the worker also rechecks before every send).
    await prisma.emailCampaignRecipient.updateMany({ where: { email: sub.email, status: { in: ["PENDING", "DEFERRED"] } }, data: { status: "SKIPPED", lastError: "Unsubscribed" } });
  }
  return true;
}

