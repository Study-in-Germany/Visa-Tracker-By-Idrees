import { prisma } from "@/lib/db";
import { audit, getLimits } from "./config";
import { buildCampaignMessage, type FrozenSender } from "./message";
import { classifyFailure, getTransport, type MailTransport } from "./transport";

const RETRY_DELAYS_MIN = [2, 10, 45, 180];
const MAX_ATTEMPTS = RETRY_DELAYS_MIN.length + 1;
const STALE_LOCK_MS = 10 * 60_000;

type Claimed = { id: string; email: string; name: string | null; applicantId: string | null; fields: unknown; attempts: number };

export type WorkerResult = { promoted: number; processed: number; accepted: number; deferred: number; failed: number; skipped: number; uncertain: number; paused: string[]; completed: string[] };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Postgres advisory lock so overlapping cron invocations can not run two workers against the same queue. */
async function withWorkerLock<T>(fn: () => Promise<T>): Promise<T | null> {
  const key = 727_001;
  const got = await prisma.$queryRaw<{ ok: boolean }[]>`SELECT pg_try_advisory_lock(${key}) AS ok`;
  if (!got[0]?.ok) return null;
  try {
    return await fn();
  } finally {
    await prisma.$queryRaw`SELECT pg_advisory_unlock(${key})`.catch(() => undefined);
  }
}

/**
 * Processes due campaign work within `budgetMs`. Safe to call concurrently and repeatedly (cron, "send now", external pinger).
 * Durable state lives in Postgres; nothing depends on the browser or on in-memory timers.
 */
export async function runBroadcastWorker(opts: { budgetMs?: number; transport?: MailTransport } = {}): Promise<WorkerResult | null> {
  return withWorkerLock(() => run(opts));
}

async function run(opts: { budgetMs?: number; transport?: MailTransport }): Promise<WorkerResult> {
  const deadline = Date.now() + (opts.budgetMs ?? 40_000);
  const transport = opts.transport ?? getTransport();
  const limits = await getLimits();
  const res: WorkerResult = { promoted: 0, processed: 0, accepted: 0, deferred: 0, failed: 0, skipped: 0, uncertain: 0, paused: [], completed: [] };

  // 1. Scheduled → queued when due.
  const due = await prisma.emailCampaign.updateMany({ where: { status: "SCHEDULED", scheduledAt: { lte: new Date() } }, data: { status: "QUEUED" } });
  res.promoted = due.count;

  // 2. Recipients stuck in PROCESSING were interrupted mid-send. They may or may not have been accepted, so never resend them blindly.
  const stale = await prisma.emailCampaignRecipient.findMany({ where: { status: "PROCESSING", lockedAt: { lt: new Date(Date.now() - STALE_LOCK_MS) } }, select: { id: true, campaignId: true }, take: 500 });
  if (stale.length) {
    await prisma.emailCampaignRecipient.updateMany({ where: { id: { in: stale.map((s) => s.id) } }, data: { status: "UNCERTAIN", lastError: "Sending was interrupted; the message may already have been accepted. Not resent automatically." } });
    await prisma.emailDeliveryEvent.createMany({ data: stale.map((s) => ({ campaignId: s.campaignId, recipientId: s.id, type: "UNCERTAIN", detail: "Worker interrupted during send" })) });
    res.uncertain += stale.length;
  }

  const campaigns = await prisma.emailCampaign.findMany({ where: { status: { in: ["QUEUED", "SENDING"] } }, orderBy: { createdAt: "asc" }, take: limits.maxConcurrentCampaigns });

  for (const campaign of campaigns) {
    if (Date.now() > deadline - 3000) break;
    if (campaign.status === "QUEUED") {
      await prisma.emailCampaign.updateMany({ where: { id: campaign.id, status: "QUEUED" }, data: { status: "SENDING", startedAt: campaign.startedAt ?? new Date() } });
    }
    const frozen = ((campaign.audience as any)?._frozen?.sender ?? null) as FrozenSender | null;
    if (!frozen) {
      await prisma.emailCampaign.update({ where: { id: campaign.id }, data: { status: "PAUSED", pausedReason: "Missing frozen sender snapshot" } });
      res.paused.push(campaign.id);
      continue;
    }
    if (!transport.isConfigured()) {
      await prisma.emailCampaign.update({ where: { id: campaign.id }, data: { status: "PAUSED", pausedReason: "SMTP is not configured" } });
      res.paused.push(campaign.id);
      continue;
    }

    while (Date.now() < deadline - 3000) {
      // Re-read status so pause/cancel take effect between batches.
      const fresh = await prisma.emailCampaign.findUnique({ where: { id: campaign.id }, select: { status: true } });
      if (fresh?.status !== "SENDING") break;

      const quota = await remainingQuota(limits);
      if (quota <= 0) break; // hourly/daily provider limit reached; resume on next tick
      const claimed = await claim(campaign.id, Math.min(limits.batchSize, quota));
      if (!claimed.length) {
        await maybeComplete(campaign.id, res);
        break;
      }
      const tokens = await prisma.emailSubscription.findMany({ where: { email: { in: claimed.map((c) => c.email) } }, select: { email: true, token: true, status: true } });
      const tokenMap = new Map(tokens.map((t) => [t.email, t]));

      const outcome = { rejected: 0, tried: 0, authFailed: false };
      for (let i = 0; i < claimed.length && Date.now() < deadline - 2000; i += limits.concurrency) {
        const slice = claimed.slice(i, i + limits.concurrency);
        const started = Date.now();
        await Promise.all(slice.map((r) => sendOne(r, campaign, frozen, tokenMap, transport, res, outcome)));
        const minMs = (slice.length / Math.max(0.1, transport.maxPerSecond)) * 1000;
        if (Date.now() - started < minMs) await sleep(minMs - (Date.now() - started));
        if (outcome.authFailed) break;
      }
      // Anything claimed but not reached before the deadline goes back to the queue untouched.
      await prisma.emailCampaignRecipient.updateMany({ where: { campaignId: campaign.id, status: "PROCESSING", id: { in: claimed.map((c) => c.id) }, lockedAt: { gte: new Date(Date.now() - 5 * 60_000) }, sentAt: null, lastError: null }, data: { status: "PENDING", attempts: { decrement: 1 }, lockedAt: null } });

      if (outcome.authFailed) {
        await prisma.emailCampaign.updateMany({ where: { id: campaign.id, status: "SENDING" }, data: { status: "PAUSED", pausedReason: "The mail server rejected the credentials. Check SMTP settings, then resume." } });
        await audit(null, "campaign.auto_pause", "campaign", campaign.id, { reason: "auth_failure" });
        res.paused.push(campaign.id);
        break;
      }
      // Pause on a serious reputation signal: a large share of this batch permanently rejected.
      if (outcome.tried >= 10 && outcome.rejected / outcome.tried >= 0.4) {
        await prisma.emailCampaign.updateMany({ where: { id: campaign.id, status: "SENDING" }, data: { status: "PAUSED", pausedReason: `Paused automatically: ${outcome.rejected} of ${outcome.tried} recipients in the last batch were rejected. Review the list and sender reputation before resuming.` } });
        await audit(null, "campaign.auto_pause", "campaign", campaign.id, { reason: "high_rejection_rate", rejected: outcome.rejected, tried: outcome.tried });
        res.paused.push(campaign.id);
        break;
      }
    }
  }
  return res;
}

async function remainingQuota(limits: Awaited<ReturnType<typeof getLimits>>): Promise<number> {
  const now = Date.now();
  const sent = { in: ["ACCEPTED", "UNCERTAIN", "PROCESSING"] as ("ACCEPTED" | "UNCERTAIN" | "PROCESSING")[] };
  const [hour, day] = await Promise.all([
    prisma.emailCampaignRecipient.count({ where: { status: sent, OR: [{ sentAt: { gte: new Date(now - 3_600_000) } }, { status: "PROCESSING" }] } }),
    prisma.emailCampaignRecipient.count({ where: { status: sent, OR: [{ sentAt: { gte: new Date(now - 86_400_000) } }, { status: "PROCESSING" }] } }),
  ]);
  return Math.min(limits.emailsPerHour - hour, limits.emailsPerDay - day);
}

/** Atomically claims due recipients. SKIP LOCKED means two workers can never hold the same row. */
async function claim(campaignId: string, n: number): Promise<Claimed[]> {
  return prisma.$queryRaw<Claimed[]>`
    UPDATE "EmailCampaignRecipient" SET status = 'PROCESSING', "lockedAt" = now(), attempts = attempts + 1
    WHERE id IN (
      SELECT id FROM "EmailCampaignRecipient"
      WHERE "campaignId" = ${campaignId} AND status IN ('PENDING','DEFERRED') AND "nextAttemptAt" <= now()
      ORDER BY "nextAttemptAt", id LIMIT ${n} FOR UPDATE SKIP LOCKED)
    RETURNING id, email, name, "applicantId", fields, attempts`;
}

async function event(campaignId: string, recipientId: string, type: string, detail?: string) {
  await prisma.emailDeliveryEvent.create({ data: { campaignId, recipientId, type, detail: detail?.slice(0, 300) } });
}

async function sendOne(
  r: Claimed,
  campaign: { id: string; subject: string; previewText: string | null; content: unknown; trackClicks: boolean },
  sender: FrozenSender,
  tokens: Map<string, { token: string; status: string }>,
  transport: MailTransport,
  res: WorkerResult,
  outcome: { rejected: number; tried: number; authFailed: boolean }
) {
  res.processed++;
  outcome.tried++;
  const sub = tokens.get(r.email);
  // Suppression and unsubscribe are rechecked immediately before each send.
  const suppressed = await prisma.emailSuppression.findUnique({ where: { email: r.email }, select: { id: true } });
  if (!sub || sub.status === "UNSUBSCRIBED" || suppressed) {
    await prisma.emailCampaignRecipient.update({ where: { id: r.id }, data: { status: "SKIPPED", lastError: suppressed ? "Suppressed" : "Unsubscribed or no subscription" } });
    await event(campaign.id, r.id, "SKIPPED", suppressed ? "suppressed" : "unsubscribed");
    res.skipped++;
    outcome.tried--;
    return;
  }
  await event(campaign.id, r.id, "PROCESSING");
  try {
    const msg = buildCampaignMessage({ campaignId: campaign.id, recipientId: r.id, subject: campaign.subject, previewText: campaign.previewText, content: campaign.content, sender, recipient: r, subscriptionToken: sub.token, trackClicks: campaign.trackClicks });
    const sent = await transport.send(msg);
    await prisma.emailCampaignRecipient.update({ where: { id: r.id }, data: { status: "ACCEPTED", messageId: sent.messageId, sentAt: new Date(), lastError: null } });
    await event(campaign.id, r.id, "SMTP_ACCEPTED", sent.response);
    res.accepted++;
  } catch (err) {
    const f = classifyFailure(err);
    const base = { lockedAt: null as Date | null, lastError: f.message };
    if (f.kind === "retry" && r.attempts < MAX_ATTEMPTS) {
      const mins = RETRY_DELAYS_MIN[Math.min(r.attempts - 1, RETRY_DELAYS_MIN.length - 1)];
      await prisma.emailCampaignRecipient.update({ where: { id: r.id }, data: { ...base, status: "DEFERRED", nextAttemptAt: new Date(Date.now() + mins * 60_000) } });
      await event(campaign.id, r.id, "DEFERRED", f.message);
      res.deferred++;
    } else if (f.kind === "uncertain") {
      // The message may have been accepted before the connection dropped. Do not resend automatically.
      await prisma.emailCampaignRecipient.update({ where: { id: r.id }, data: { ...base, status: "UNCERTAIN", sentAt: new Date() } });
      await event(campaign.id, r.id, "UNCERTAIN", f.message);
      res.uncertain++;
    } else if (f.kind === "auth") {
      await prisma.emailCampaignRecipient.update({ where: { id: r.id }, data: { ...base, status: "PENDING", attempts: { decrement: 1 } } });
      await event(campaign.id, r.id, "AUTH_FAILED", f.message);
      outcome.authFailed = true;
    } else if (f.kind === "hard_bounce") {
      await prisma.emailCampaignRecipient.update({ where: { id: r.id }, data: { ...base, status: "BOUNCED" } });
      await event(campaign.id, r.id, "BOUNCED", f.message);
      await prisma.emailSuppression.upsert({ where: { email: r.email }, create: { email: r.email, reason: "HARD_BOUNCE", note: f.message.slice(0, 200), campaignId: campaign.id }, update: {} });
      res.failed++;
      outcome.rejected++;
    } else {
      await prisma.emailCampaignRecipient.update({ where: { id: r.id }, data: { ...base, status: "FAILED" } });
      await event(campaign.id, r.id, "FAILED", f.message);
      res.failed++;
      if (f.kind === "permanent") outcome.rejected++;
    }
  }
}

async function maybeComplete(campaignId: string, res: WorkerResult) {
  const open = await prisma.emailCampaignRecipient.count({ where: { campaignId, status: { in: ["PENDING", "DEFERRED", "PROCESSING"] } } });
  if (open > 0) return;
  const c = await prisma.emailCampaignRecipient.groupBy({ by: ["status"], where: { campaignId }, _count: { _all: true } });
  const n = (s: string) => c.find((g) => g.status === s)?._count._all ?? 0;
  const accepted = n("ACCEPTED") + n("UNCERTAIN");
  const bad = n("FAILED") + n("BOUNCED");
  const status = accepted === 0 && bad > 0 ? "FAILED" : bad > 0 || n("UNCERTAIN") > 0 ? "PARTIALLY_FAILED" : "COMPLETED";
  const upd = await prisma.emailCampaign.updateMany({ where: { id: campaignId, status: "SENDING" }, data: { status, completedAt: new Date() } });
  if (upd.count) res.completed.push(campaignId);
}
