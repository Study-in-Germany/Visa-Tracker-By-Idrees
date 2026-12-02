import type { EmailCampaignStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { audit, getLimits, newSubscriptionToken } from "./config";
import { audienceSchema, emptyAudience, ensureSubscriptions, resolveAudience, type AudienceDef } from "./audience";
import { sanitizeDoc, collectUrls, type EmailDoc } from "./blocks";
import { buildCampaignMessage, type FrozenSender } from "./message";
import { checkSenderDns, checkUrls, type DnsReport } from "./dns";
import { hasBlockingErrors, runPreflight, countMissingForDoc, type PreflightIssue } from "./preflight";
import { SAMPLE_RECIPIENT } from "./personalize";
import { renderEmailHtml, renderEmailText } from "./render";
import { getTransport, smtpAccountDomain } from "./transport";
import { siteUrl } from "./config";

export class BroadcastError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const EDITABLE: EmailCampaignStatus[] = ["DRAFT", "SCHEDULED"];

export type CampaignDraftInput = {
  name?: string;
  subject?: string;
  previewText?: string | null;
  senderIdentityId?: string | null;
  replyTo?: string | null;
  content?: unknown;
  audience?: unknown;
  category?: string;
  trackClicks?: boolean;
};

const EMAIL_SIMPLE = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;

export async function createCampaign(actorId: string, input: CampaignDraftInput & { content: unknown }) {
  const content = sanitizeDoc(input.content);
  const identity = await defaultIdentity();
  const c = await prisma.emailCampaign.create({
    data: {
      name: (input.name || "Untitled campaign").trim().slice(0, 120),
      subject: (input.subject || "").slice(0, 200),
      previewText: input.previewText?.slice(0, 200) || null,
      senderIdentityId: input.senderIdentityId ?? identity?.id ?? null,
      content: content as unknown as Prisma.InputJsonValue,
      audience: (audienceSchema.safeParse(input.audience).data ?? emptyAudience()) as Prisma.InputJsonValue,
      createdBy: actorId,
    },
  });
  await audit(actorId, "campaign.create", "campaign", c.id);
  return c;
}

async function defaultIdentity() {
  return prisma.emailSenderIdentity.findFirst({ where: { active: true }, orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] });
}

export async function updateCampaign(actorId: string, id: string, input: CampaignDraftInput) {
  const existing = await prisma.emailCampaign.findUnique({ where: { id }, select: { status: true } });
  if (!existing) throw new BroadcastError("Campaign not found.", 404);
  if (!EDITABLE.includes(existing.status)) throw new BroadcastError("This campaign has been sent or is sending, so its content is locked. Duplicate it to make changes.", 409);
  if (existing.status === "SCHEDULED") throw new BroadcastError("Cancel the schedule before editing this campaign.", 409);
  const data: Prisma.EmailCampaignUpdateInput = {};
  if (input.name !== undefined) data.name = input.name.trim().slice(0, 120) || "Untitled campaign";
  if (input.subject !== undefined) data.subject = input.subject.replace(/[\r\n]+/g, " ").slice(0, 200);
  if (input.previewText !== undefined) data.previewText = input.previewText ? input.previewText.replace(/[\r\n]+/g, " ").slice(0, 200) : null;
  if (input.replyTo !== undefined) {
    if (input.replyTo && !EMAIL_SIMPLE.test(input.replyTo)) throw new BroadcastError("Reply-to is not a valid email address.");
    data.replyTo = input.replyTo || null;
  }
  if (input.senderIdentityId !== undefined) {
    if (input.senderIdentityId) {
      const s = await prisma.emailSenderIdentity.findUnique({ where: { id: input.senderIdentityId } });
      if (!s) throw new BroadcastError("Unknown sender identity.");
      data.senderIdentity = { connect: { id: s.id } };
    } else data.senderIdentity = { disconnect: true };
  }
  if (input.content !== undefined) data.content = sanitizeDoc(input.content) as unknown as Prisma.InputJsonValue;
  if (input.audience !== undefined) {
    const parsed = audienceSchema.safeParse(input.audience);
    if (!parsed.success) throw new BroadcastError("The audience selection is invalid.");
    data.audience = parsed.data as Prisma.InputJsonValue;
  }
  if (input.category !== undefined) data.category = input.category.slice(0, 40);
  if (input.trackClicks !== undefined) data.trackClicks = !!input.trackClicks;
  // Compare-and-set on status so a concurrent "send" can never be overwritten by an autosave.
  const res = await prisma.emailCampaign.updateMany({ where: { id, status: "DRAFT" }, data: data as any });
  if (res.count === 0) throw new BroadcastError("This campaign is no longer editable.", 409);
  return prisma.emailCampaign.findUniqueOrThrow({ where: { id } });
}

export async function duplicateCampaign(actorId: string, id: string) {
  const src = await prisma.emailCampaign.findUnique({ where: { id } });
  if (!src) throw new BroadcastError("Campaign not found.", 404);
  const { _frozen: _f, ...audience } = (src.audience || {}) as any;
  const c = await prisma.emailCampaign.create({
    data: {
      name: `${src.name} (copy)`.slice(0, 120), subject: src.subject, previewText: src.previewText, category: src.category,
      senderIdentityId: src.senderIdentityId, replyTo: src.replyTo, content: src.content as Prisma.InputJsonValue,
      audience: audience as Prisma.InputJsonValue, trackClicks: src.trackClicks, createdBy: actorId,
    },
  });
  await audit(actorId, "campaign.duplicate", "campaign", c.id, { from: id });
  return c;
}

export async function deleteDraft(actorId: string, id: string) {
  const res = await prisma.emailCampaign.deleteMany({ where: { id, status: "DRAFT" } });
  if (!res.count) throw new BroadcastError("Only drafts can be deleted. Sent campaigns are kept for the record.", 409);
  await audit(actorId, "campaign.delete", "campaign", id);
}

// ───────────── Preflight & review ─────────────

export type ReviewResult = {
  issues: PreflightIssue[];
  blocking: boolean;
  summary: Awaited<ReturnType<typeof resolveAudience>>;
  sender: { fromName: string; fromEmail: string; replyTo: string | null; verified: boolean } | null;
  dns: DnsReport | null;
  usage: { eligible: number; perHour: number; perDay: number; estimatedHours: number };
  resources: { title: string; href: string }[];
};

export async function reviewCampaign(id: string, opts: { checkLinks?: boolean } = {}): Promise<ReviewResult> {
  const c = await prisma.emailCampaign.findUnique({ where: { id }, include: { senderIdentity: true } });
  if (!c) throw new BroadcastError("Campaign not found.", 404);
  const def = audienceSchema.parse(c.audience);
  const limits = await getLimits();
  const doc = sanitizeDoc(c.content);
  const summary = await resolveAudience(def);
  const sender = c.senderIdentity;
  const dns = sender ? await checkSenderDns(sender.fromEmail).catch(() => null) : null;
  const urlChecks = opts.checkLinks ? await checkUrls(collectUrls(doc)) : undefined;
  const issues = runPreflight({
    doc, subject: c.subject, previewText: c.previewText,
    sender: sender ? { fromEmail: sender.fromEmail, verified: !!sender.verifiedAt, active: sender.active } : null,
    eligibleRecipients: summary.eligible, maxRecipients: limits.maxRecipientsPerCampaign, urlChecks,
    dns: dns ? { spf: dns.spf.found, dmarc: dns.dmarc.found, dkim: dns.dkim.found } : null,
    smtpConfigured: getTransport().isConfigured(), scheduledAt: c.scheduledAt,
    missingPersonalization: await countMissing(def, doc, c.subject),
  });
  return {
    issues, blocking: hasBlockingErrors(issues), summary,
    sender: sender ? { fromName: sender.fromName, fromEmail: sender.fromEmail, replyTo: c.replyTo || sender.replyTo, verified: !!sender.verifiedAt } : null,
    dns,
    usage: { eligible: summary.eligible, perHour: limits.emailsPerHour, perDay: limits.emailsPerDay, estimatedHours: Math.ceil(Math.max(summary.eligible / limits.emailsPerHour, (summary.eligible / limits.emailsPerDay) * 24)) },
    resources: collectUrls(doc).filter((u) => u.kind === "link" && u.url.startsWith(`${siteUrl()}/resources/`)).map((u) => ({ title: u.url.split("/").pop() || u.url, href: u.url })),
  };
}

/** Samples the audience for recipients lacking a variable used in the email (no inline fallback). Capped for speed. */
async function countMissing(def: AudienceDef, doc: EmailDoc, subject: string): Promise<number> {
  let missing = 0;
  let seen = 0;
  await resolveAudience(def, async (batch) => {
    for (const r of batch) {
      if (seen++ > 5000) return;
      if (countMissingForDoc(doc, subject, { name: r.name, university: r.fields.university, intake: r.fields.intake, embassy: r.fields.embassy, applicationStatus: r.fields.status }).length) missing++;
    }
  });
  return missing;
}

// ───────────── Send / schedule ─────────────

export async function confirmCampaign(actorId: string, id: string, opts: { scheduledAt?: Date | null }) {
  const c = await prisma.emailCampaign.findUnique({ where: { id }, include: { senderIdentity: true } });
  if (!c) throw new BroadcastError("Campaign not found.", 404);
  if (!EDITABLE.includes(c.status)) throw new BroadcastError("This campaign has already been sent or is being sent.", 409);
  if (opts.scheduledAt && opts.scheduledAt.getTime() < Date.now() + 60_000) throw new BroadcastError("Choose a send time at least a minute in the future.");
  if (c.status === "SCHEDULED") throw new BroadcastError("Cancel the schedule first to change it.", 409);

  const review = await reviewCampaign(id, { checkLinks: true });
  if (review.blocking) throw new BroadcastError("Fix the blocking issues in the review before sending.", 422);
  const sender = c.senderIdentity!;
  const limits = await getLimits();
  const active = await prisma.emailCampaign.count({ where: { status: { in: ["QUEUED", "SENDING"] } } });
  if (!opts.scheduledAt && active >= limits.maxConcurrentCampaigns) throw new BroadcastError(`Only ${limits.maxConcurrentCampaigns} campaigns may send at once. Wait for one to finish or schedule this one.`, 429);

  // Compare-and-set: a double-click or two admins racing can only win once.
  const lock = await prisma.emailCampaign.updateMany({ where: { id, status: "DRAFT" }, data: { status: "QUEUED" } });
  if (lock.count !== 1) throw new BroadcastError("This campaign was already submitted.", 409);

  try {
    const def = audienceSchema.parse(c.audience);
    const doc = sanitizeDoc(c.content);
    const frozen: FrozenSender = { fromName: sender.fromName, fromEmail: sender.fromEmail, replyTo: c.replyTo || sender.replyTo };
    let total = 0;
    await prisma.emailCampaignRecipient.deleteMany({ where: { campaignId: id } });
    await resolveAudience(def, async (batch) => {
      await ensureSubscriptions(batch, (r) => `admin_attested:${r.source}`);
      await prisma.emailCampaignRecipient.createMany({
        data: batch.map((r) => ({ campaignId: id, email: r.email, name: r.name, applicantId: r.applicantId, source: r.source, fields: r.fields as Prisma.InputJsonValue })),
        skipDuplicates: true,
      });
      total += batch.length;
    });
    const sampleCtx = { recipient: SAMPLE_RECIPIENT, previewText: c.previewText || "", unsubscribeUrl: "{{unsubscribeUrl}}", preferencesUrl: "{{preferencesUrl}}", siteUrl: siteUrl() };
    await prisma.emailCampaign.update({
      where: { id },
      data: {
        status: opts.scheduledAt ? "SCHEDULED" : "QUEUED",
        scheduledAt: opts.scheduledAt ?? null,
        recipientCount: total,
        htmlSnapshot: renderEmailHtml(doc, sampleCtx),
        textSnapshot: renderEmailText(doc, sampleCtx),
        snapshotAt: new Date(),
        audience: { ...def, _frozen: { sender: frozen, summary: review.summary } } as unknown as Prisma.InputJsonValue,
        trackClicks: c.trackClicks && limits.trackClicks,
      },
    });
    await audit(actorId, opts.scheduledAt ? "campaign.schedule" : "campaign.send", "campaign", id, { recipients: total, consent: def.consent.note || null, attested: [def.consent.students && "students", def.consent.manual && "manual", def.consent.imports && "imports"].filter(Boolean) as string[] });
    return { recipients: total };
  } catch (e) {
    await prisma.emailCampaignRecipient.deleteMany({ where: { campaignId: id } });
    await prisma.emailCampaign.update({ where: { id }, data: { status: "DRAFT" } });
    throw e;
  }
}

export async function cancelSchedule(actorId: string, id: string) {
  const res = await prisma.emailCampaign.updateMany({ where: { id, status: "SCHEDULED" }, data: { status: "DRAFT", scheduledAt: null, snapshotAt: null, htmlSnapshot: null, textSnapshot: null, recipientCount: 0 } });
  if (!res.count) throw new BroadcastError("This campaign is not scheduled.", 409);
  await prisma.emailCampaignRecipient.deleteMany({ where: { campaignId: id } });
  await audit(actorId, "campaign.unschedule", "campaign", id);
}

export async function cancelCampaign(actorId: string, id: string) {
  const res = await prisma.emailCampaign.updateMany({ where: { id, status: { in: ["QUEUED", "SENDING", "PAUSED", "SCHEDULED"] } }, data: { status: "CANCELLED", completedAt: new Date() } });
  if (!res.count) throw new BroadcastError("This campaign can not be cancelled in its current state.", 409);
  const cancelled = await prisma.emailCampaignRecipient.updateMany({ where: { campaignId: id, status: { in: ["PENDING", "DEFERRED"] } }, data: { status: "CANCELLED" } });
  await prisma.emailDeliveryEvent.create({ data: { campaignId: id, type: "CAMPAIGN_CANCELLED", detail: `${cancelled.count} pending deliveries cancelled` } });
  await audit(actorId, "campaign.cancel", "campaign", id, { cancelled: cancelled.count });
}

export async function pauseCampaign(actorId: string | null, id: string, reason = "Paused by an administrator") {
  const res = await prisma.emailCampaign.updateMany({ where: { id, status: { in: ["QUEUED", "SENDING"] } }, data: { status: "PAUSED", pausedReason: reason } });
  if (!res.count) throw new BroadcastError("Only a sending campaign can be paused.", 409);
  await audit(actorId, "campaign.pause", "campaign", id, { reason });
}

export async function resumeCampaign(actorId: string, id: string) {
  const res = await prisma.emailCampaign.updateMany({ where: { id, status: "PAUSED" }, data: { status: "QUEUED", pausedReason: null } });
  if (!res.count) throw new BroadcastError("Only a paused campaign can be resumed.", 409);
  await audit(actorId, "campaign.resume", "campaign", id);
}

// ───────────── Test email ─────────────

export function allowedTestAddresses(adminEmail: string | null | undefined): Set<string> {
  const set = new Set<string>();
  if (adminEmail) set.add(adminEmail.toLowerCase());
  for (const e of (process.env.BROADCAST_TEST_RECIPIENTS || "").split(/[\s,;]+/)) if (e) set.add(e.toLowerCase());
  return set;
}

/** Sends a single test message to an authorised address. Creates no recipient rows, no events, and never touches campaign state. */
export async function sendTestEmail(input: { actorId: string; adminEmail: string | null; to: string; subject: string; previewText?: string | null; content: unknown; senderIdentityId?: string | null; replyTo?: string | null }) {
  const to = input.to.trim().toLowerCase();
  if (!allowedTestAddresses(input.adminEmail).has(to)) throw new BroadcastError("Test emails can only be sent to your own address or an address listed in BROADCAST_TEST_RECIPIENTS.", 403);
  const transport = getTransport();
  if (!transport.isConfigured()) throw new BroadcastError("SMTP is not configured.", 503);
  const sender = input.senderIdentityId ? await prisma.emailSenderIdentity.findUnique({ where: { id: input.senderIdentityId } }) : await defaultIdentity();
  if (!sender || !sender.active) throw new BroadcastError("Choose an active sender identity.");
  if (!sender.verifiedAt) throw new BroadcastError("The sender identity is not verified yet.");
  const msg = buildCampaignMessage({
    campaignId: "test", recipientId: "test", subject: `[Test] ${input.subject || "(no subject)"}`, previewText: input.previewText, content: input.content,
    sender: { fromName: sender.fromName, fromEmail: sender.fromEmail, replyTo: input.replyTo || sender.replyTo }, recipient: { email: to, name: SAMPLE_RECIPIENT.name, fields: { university: SAMPLE_RECIPIENT.university, intake: SAMPLE_RECIPIENT.intake, embassy: SAMPLE_RECIPIENT.embassy, status: SAMPLE_RECIPIENT.applicationStatus } },
    subscriptionToken: "test-token", trackClicks: false,
  });
  // The test unsubscribe link is deliberately inert.
  const res = await transport.send(msg);
  await audit(input.actorId, "campaign.test_send", "campaign", undefined, { to });
  return res;
}

// ───────────── Stats ─────────────

export async function campaignStats(id: string) {
  const [groups, clicks, unsubs, bounced] = await Promise.all([
    prisma.emailCampaignRecipient.groupBy({ by: ["status"], where: { campaignId: id }, _count: { _all: true } }),
    prisma.emailDeliveryEvent.count({ where: { campaignId: id, type: "CLICKED" } }),
    prisma.emailDeliveryEvent.count({ where: { campaignId: id, type: "UNSUBSCRIBED" } }),
    prisma.emailDeliveryEvent.count({ where: { campaignId: id, type: "BOUNCED" } }),
  ]);
  const by: Record<string, number> = {};
  for (const g of groups) by[g.status] = g._count._all;
  const total = Object.values(by).reduce((a, b) => a + b, 0);
  const done = (by.ACCEPTED || 0) + (by.FAILED || 0) + (by.BOUNCED || 0) + (by.SKIPPED || 0) + (by.CANCELLED || 0) + (by.UNCERTAIN || 0);
  return { total, byStatus: by, accepted: by.ACCEPTED || 0, failed: (by.FAILED || 0) + (by.BOUNCED || 0), pending: (by.PENDING || 0) + (by.DEFERRED || 0) + (by.PROCESSING || 0), skipped: by.SKIPPED || 0, uncertain: by.UNCERTAIN || 0, clicks, unsubscribes: unsubs, bounced, progress: total ? done / total : 0 };
}

export { newSubscriptionToken, smtpAccountDomain };
