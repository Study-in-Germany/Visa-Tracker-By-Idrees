import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { normalizeEmail } from "./recipients";
import { newSubscriptionToken } from "./config";

// ───────────── Audience definition (stored on the campaign) ─────────────

const strList = z.array(z.string().trim().min(1).max(160)).max(50).optional();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional();

export const STUDENT_DATE_FIELDS = ["createdAt", "waitingListDate", "submissionInviteDate", "documentSubmissionDate", "appointmentDate", "decisionDate"] as const;

export const studentFiltersSchema = z.object({
  consulate: strList,
  university: strList,
  intake: strList,
  visaStatus: z.array(z.enum(["WAITING_LIST", "WAITING_FOR_SUBMISSION", "SUBMISSION_RECEIVED", "UNDER_CORRECTION", "APPOINTMENT_SCHEDULED", "PROCESSING", "VISA_ISSUED", "VISA_REJECTED", "WITHDRAWN", "OTHER"])).max(10).optional(),
  waitingListCategory: strList,
  registeredFrom: isoDate,
  registeredTo: isoDate,
  dateField: z.enum(STUDENT_DATE_FIELDS).optional(),
  dateFrom: isoDate,
  dateTo: isoDate,
  q: z.string().trim().max(120).optional(),
});
export type StudentFilters = z.infer<typeof studentFiltersSchema>;

export const audienceSchema = z.object({
  subscribers: z.object({
    mode: z.enum(["all", "recent", "selected"]),
    recentDays: z.number().int().min(1).max(365).optional(),
    ids: z.array(z.string().max(40)).max(5000).optional(),
  }).optional(),
  students: z.object({
    mode: z.enum(["all_matching", "selected"]),
    filters: studentFiltersSchema.default({}),
    selectedIds: z.array(z.string().max(40)).max(20000).optional(),
    excludedIds: z.array(z.string().max(40)).max(20000).optional(),
  }).optional(),
  manual: z.object({ emails: z.array(z.string().max(254)).max(5000) }).optional(),
  imports: z.object({ importIds: z.array(z.string().max(40)).max(20) }).optional(),
  /** Administrator attestations. Attestation never overrides an unsubscribe or suppression. */
  consent: z.object({
    students: z.boolean().optional(),
    manual: z.boolean().optional(),
    imports: z.boolean().optional(),
    note: z.string().trim().max(300).optional(),
  }).default({}),
});
export type AudienceDef = z.infer<typeof audienceSchema>;

export function emptyAudience(): AudienceDef {
  return { consent: {} };
}

// ───────────── Student query ─────────────

export function studentWhere(f: StudentFilters): Prisma.ApplicantWhereInput {
  const and: Prisma.ApplicantWhereInput[] = [{ approval: "APPROVED" }, { disabledAt: null }, { email: { not: null } }];
  if (f.consulate?.length) and.push({ consulate: { in: f.consulate } });
  if (f.university?.length) and.push({ university: { in: f.university } });
  if (f.intake?.length) and.push({ intake: { in: f.intake } });
  if (f.visaStatus?.length) and.push({ visaStatus: { in: f.visaStatus as any } });
  if (f.waitingListCategory?.length) and.push({ waitingListCategory: { in: f.waitingListCategory } });
  const range = (from?: string, to?: string) => ({ ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}), ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}) });
  if (f.registeredFrom || f.registeredTo) and.push({ createdAt: range(f.registeredFrom, f.registeredTo) });
  if (f.dateField && (f.dateFrom || f.dateTo)) and.push({ [f.dateField]: range(f.dateFrom, f.dateTo) } as Prisma.ApplicantWhereInput);
  if (f.q) and.push({ OR: [{ name: { contains: f.q, mode: "insensitive" } }, { email: { contains: f.q, mode: "insensitive" } }, { publicId: { contains: f.q, mode: "insensitive" } }] });
  return { AND: and };
}

// ───────────── Candidate iteration ─────────────

export type Candidate = {
  email: string;
  name: string | null;
  applicantId: string | null;
  source: "student" | "subscriber" | "manual" | "import";
  /** Source needs admin attestation to be treated as consented (no SUBSCRIBED record). */
  fields: Record<string, string>;
  importConsent?: string;
};

const CHUNK = 1000;
const STATUS_LABEL: Record<string, string> = {
  WAITING_LIST: "Waiting list", WAITING_FOR_SUBMISSION: "Waiting for submission", SUBMISSION_RECEIVED: "Submission received", UNDER_CORRECTION: "Under correction",
  APPOINTMENT_SCHEDULED: "Appointment scheduled", PROCESSING: "Processing", VISA_ISSUED: "Visa issued", VISA_REJECTED: "Visa rejected", WITHDRAWN: "Withdrawn", OTHER: "Other",
};

async function* iterate(def: AudienceDef): AsyncGenerator<Candidate[]> {
  if (def.subscribers) {
    const s = def.subscribers;
    const base: Prisma.EmailSubscriptionWhereInput = { status: "SUBSCRIBED" };
    if (s.mode === "recent") base.createdAt = { gte: new Date(Date.now() - (s.recentDays ?? 30) * 86_400_000) };
    if (s.mode === "selected") base.id = { in: s.ids ?? [] };
    let cursor: string | undefined;
    for (;;) {
      const rows = await prisma.emailSubscription.findMany({ where: base, orderBy: { id: "asc" }, take: CHUNK, ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}), select: { id: true, email: true, name: true, applicantId: true } });
      if (!rows.length) break;
      cursor = rows[rows.length - 1].id;
      yield rows.map((r) => ({ email: r.email, name: r.name, applicantId: r.applicantId, source: "subscriber" as const, fields: {} }));
    }
  }
  if (def.students) {
    const s = def.students;
    const where: Prisma.ApplicantWhereInput = s.mode === "selected" ? { AND: [studentWhere({}), { id: { in: s.selectedIds ?? [] } }] } : studentWhere(s.filters);
    const excluded = new Set(s.excludedIds ?? []);
    let cursor: string | undefined;
    for (;;) {
      const rows = await prisma.applicant.findMany({
        where, orderBy: { id: "asc" }, take: CHUNK, ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
        select: { id: true, name: true, email: true, university: true, intake: true, consulate: true, visaStatus: true },
      });
      if (!rows.length) break;
      cursor = rows[rows.length - 1].id;
      yield rows.filter((r) => !excluded.has(r.id)).map((r) => ({
        email: r.email || "", name: r.name, applicantId: r.id, source: "student" as const,
        fields: { university: r.university || "", intake: r.intake || "", embassy: r.consulate || "", status: STATUS_LABEL[r.visaStatus] || "" },
      }));
    }
  }
  if (def.manual?.emails.length) {
    yield def.manual.emails.map((e) => ({ email: e, name: null, applicantId: null, source: "manual" as const, fields: {} }));
  }
  if (def.imports?.importIds.length) {
    let cursor: string | undefined;
    for (;;) {
      const rows = await prisma.emailImportRow.findMany({ where: { importId: { in: def.imports.importIds }, selected: true, validation: "VALID" }, orderBy: { id: "asc" }, take: CHUNK, ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}) });
      if (!rows.length) break;
      cursor = rows[rows.length - 1].id;
      yield rows.map((r) => ({ email: r.email, name: r.name, applicantId: null, source: "import" as const, fields: (r.fields as Record<string, string>) || {}, importConsent: r.consent }));
    }
  }
}

export type AudienceSummary = {
  candidates: number;
  eligible: number;
  duplicatesRemoved: number;
  invalid: number;
  suppressed: number;
  unsubscribed: number;
  consentPending: number;
  bySource: Record<string, number>;
};

export type EligibleRecipient = Candidate & { subscribed: boolean };

/**
 * Streams the audience, removing duplicates across all sources, invalid addresses, suppressed/unsubscribed addresses and
 * addresses without consent. Calls `onEligible` once per chunk of eligible recipients.
 */
export async function resolveAudience(
  def: AudienceDef,
  onEligible?: (batch: EligibleRecipient[]) => Promise<void>,
  limit = Infinity
): Promise<AudienceSummary> {
  const sum: AudienceSummary = { candidates: 0, eligible: 0, duplicatesRemoved: 0, invalid: 0, suppressed: 0, unsubscribed: 0, consentPending: 0, bySource: {} };
  const seen = new Set<string>();
  for await (const chunk of iterate(def)) {
    const fresh: Candidate[] = [];
    for (const c of chunk) {
      sum.candidates++;
      const email = normalizeEmail(c.email);
      if (!email) { sum.invalid++; continue; }
      if (seen.has(email)) { sum.duplicatesRemoved++; continue; }
      seen.add(email);
      fresh.push({ ...c, email });
    }
    if (!fresh.length) continue;
    const emails = fresh.map((c) => c.email);
    const [subs, supp] = await Promise.all([
      prisma.emailSubscription.findMany({ where: { email: { in: emails } }, select: { email: true, status: true } }),
      prisma.emailSuppression.findMany({ where: { email: { in: emails } }, select: { email: true } }),
    ]);
    const subMap = new Map(subs.map((s) => [s.email, s.status]));
    const suppSet = new Set(supp.map((s) => s.email));
    const ok: EligibleRecipient[] = [];
    for (const c of fresh) {
      const st = subMap.get(c.email);
      if (suppSet.has(c.email)) { sum.suppressed++; continue; }
      if (st === "UNSUBSCRIBED") { sum.unsubscribed++; continue; }
      const attested = c.source === "student" ? def.consent.students : c.source === "manual" ? def.consent.manual : c.source === "import" ? def.consent.imports : false;
      const consented = st === "SUBSCRIBED" || (!!attested && (st === undefined || st === "PENDING"));
      if (!consented) { sum.consentPending++; continue; }
      if (sum.eligible >= limit) { sum.consentPending += 0; continue; }
      sum.eligible++;
      sum.bySource[c.source] = (sum.bySource[c.source] || 0) + 1;
      ok.push({ ...c, subscribed: st === "SUBSCRIBED" });
    }
    if (ok.length && onEligible) await onEligible(ok);
  }
  return sum;
}

/**
 * Ensures every recipient has a subscription row (for its unsubscribe token). Existing rows are never modified, so a file import
 * or attestation can not re-subscribe an unsubscribed address. Attested recipients are recorded with their consent source.
 */
export async function ensureSubscriptions(batch: EligibleRecipient[], consentSource: (c: EligibleRecipient) => string): Promise<void> {
  const now = new Date();
  await prisma.emailSubscription.createMany({
    data: batch.map((c) => ({
      email: c.email, name: c.name, applicantId: c.applicantId, token: newSubscriptionToken(),
      status: "SUBSCRIBED" as const, categories: ["general"], consentSource: consentSource(c), consentAt: now,
    })),
    skipDuplicates: true,
  });
  // Pending rows that the admin attested for are promoted; unsubscribed rows are never touched.
  const pendingAttested = batch.filter((c) => !c.subscribed).map((c) => c.email);
  if (pendingAttested.length) {
    await prisma.emailSubscription.updateMany({
      where: { email: { in: pendingAttested }, status: "PENDING" },
      data: { status: "SUBSCRIBED", consentAt: now, consentSource: "admin_attested" },
    });
  }
}
