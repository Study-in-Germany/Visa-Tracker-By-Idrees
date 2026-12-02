import { normalizeEmail } from "./email";

/**
 * Pure planner for legacy duplicate-email groups. No I/O: the script feeds it rows and applies its plan.
 *
 * Principles (see docs/EMAIL_IDENTITY_MIGRATION.md):
 *  - Nothing is ever deleted. "Archive" = approval REJECTED + disabledAt, fully reversible from the log.
 *  - Entries are only merged when they are provably the same journey (same person, embassy, no conflicting facts).
 *  - Entries that conflict (e.g. siblings sharing a parent's mailbox) are FLAGGED and left untouched.
 *  - Never "newest wins" and never "most complete wins": evidence of real use decides, then the original entry.
 */

export const MERGEABLE_FIELDS = [
  "gender", "city", "province", "university", "program", "intake", "visaType",
  "waitingListCategory", "sourceOfInformation", "additionalDocuments",
  "waitingListDate", "submissionInviteDate", "documentSubmissionDate", "preliminaryReviewDate",
  "correctionRequestDate", "correctionSubmittedDate", "correctionAcceptedDate", "appointmentInviteDate",
  "appointmentDate", "interviewDate", "decisionDate", "passportDispatchedDate", "passportReceivedDate",
] as const;
export type MergeableField = (typeof MERGEABLE_FIELDS)[number];

export type ReconcileRow = {
  id: string;
  publicId: string;
  name: string;
  email: string;
  consulate: string;
  createdAt: Date;
  approval: "PENDING_REVIEW" | "APPROVED" | "REJECTED";
  disabledAt: Date | null;
  emailVerifiedAt: Date | null;
  sessionCount: number;
  listingCount: number;
  fields: Partial<Record<MergeableField, string | Date | null>>;
};

export type GroupDecision =
  | { kind: "SINGLE"; emailKey: string; canonicalId: string; reason: string; rows: string[] }
  | { kind: "NO_ACTIVE"; emailKey: string; reason: string; rows: string[] }
  | {
      kind: "RESOLVED";
      emailKey: string;
      canonicalId: string;
      archiveIds: string[];
      reason: string;
      /** fields empty on the canonical entry that an archived duplicate can fill (never overwrites). */
      fill: Array<{ field: MergeableField; value: string | Date; fromId: string }>;
      rows: string[];
    }
  | { kind: "FLAGGED"; emailKey: string; reason: string; rows: string[] };

const norm = (v: unknown) => String(v ?? "").trim().replace(/\s+/g, " ").toLowerCase();
const present = (v: unknown) => v !== null && v !== undefined && String(v).trim() !== "";
const dayOf = (v: string | Date) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v));
const isActive = (r: ReconcileRow) => r.approval !== "REJECTED" && !r.disabledAt;

/** Facts that must agree for two entries to be the same journey. Free-text fields (university spelling etc.) never block a merge. */
export const IDENTITY_DATE_FIELDS = MERGEABLE_FIELDS.filter((f) => f.endsWith("Date"));

/** Names the fields on which two entries contradict each other (empty array = compatible). */
export function conflicts(a: ReconcileRow, b: ReconcileRow): string[] {
  const out: string[] = [];
  if (norm(a.name) !== norm(b.name)) out.push("name");
  if (norm(a.consulate) !== norm(b.consulate)) out.push("consulate");
  for (const f of IDENTITY_DATE_FIELDS) {
    const x = a.fields[f];
    const y = b.fields[f];
    if (present(x) && present(y) && dayOf(x as string | Date) !== dayOf(y as string | Date)) out.push(f);
  }
  return out;
}

export const areCompatible = (a: ReconcileRow, b: ReconcileRow) => conflicts(a, b).length === 0;

function soleHolder(rows: ReconcileRow[], has: (r: ReconcileRow) => boolean): ReconcileRow | null | "MANY" {
  const holders = rows.filter(has);
  if (holders.length === 0) return null;
  return holders.length === 1 ? holders[0] : "MANY";
}

export function planGroup(emailKey: string, all: ReconcileRow[]): GroupDecision {
  const rows = [...all].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.publicId.localeCompare(b.publicId));
  const ids = rows.map((r) => r.id);
  const active = rows.filter(isActive);

  if (active.length === 0) return { kind: "NO_ACTIVE", emailKey, reason: "Every entry is already suspended or rejected; nothing owns this email.", rows: ids };
  if (active.length === 1) {
    return { kind: "SINGLE", emailKey, canonicalId: active[0].id, reason: "Exactly one active entry; others are already inactive.", rows: ids };
  }

  const clash = new Set<string>();
  for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) conflicts(active[i], active[j]).forEach((c) => clash.add(c));
  if (clash.size > 0) {
    return { kind: "FLAGGED", emailKey, reason: `Active entries contradict each other on: ${[...clash].join(", ")}. They may be different people or a genuine update; needs administrator review.`, rows: ids };
  }

  // Evidence of real ownership. Each signal may name at most one entry; signals must not disagree.
  const signals: Array<[string, (r: ReconcileRow) => boolean]> = [
    ["owns marketplace listings", (r) => r.listingCount > 0],
    ["has been signed into", (r) => r.sessionCount > 0],
    ["email verified by OTP", (r) => !!r.emailVerifiedAt],
  ];
  const picks: Array<{ why: string; row: ReconcileRow }> = [];
  for (const [why, has] of signals) {
    const sole = soleHolder(active, has);
    if (sole === "MANY") continue; // signal does not discriminate between entries
    if (sole) picks.push({ why, row: sole });
  }
  const pickedIds = new Set(picks.map((p) => p.row.id));
  if (pickedIds.size > 1) {
    return { kind: "FLAGGED", emailKey, reason: "Ownership evidence points at different entries (" + picks.map((p) => `${p.row.publicId}: ${p.why}`).join("; ") + ").", rows: ids };
  }

  let canonical: ReconcileRow;
  let reason: string;
  if (picks.length > 0) {
    canonical = picks[0].row;
    reason = `Compatible duplicates; kept the entry that ${picks.map((p) => p.why).join(" and ")}.`;
  } else {
    canonical = active[0]; // already sorted: original submission
    reason = "Compatible duplicates with no ownership evidence on either; kept the original (earliest) entry and its Tracking ID.";
  }

  // A listing owner can never be archived (would orphan marketplace data).
  const archive = active.filter((r) => r.id !== canonical.id);
  if (archive.some((r) => r.listingCount > 0)) {
    return { kind: "FLAGGED", emailKey, reason: "More than one entry owns marketplace listings.", rows: ids };
  }

  const fill: Array<{ field: MergeableField; value: string | Date; fromId: string }> = [];
  for (const f of MERGEABLE_FIELDS) {
    if (present(canonical.fields[f])) continue;
    const donor = archive.find((r) => present(r.fields[f]));
    if (donor) fill.push({ field: f, value: donor.fields[f] as string | Date, fromId: donor.id });
  }

  return { kind: "RESOLVED", emailKey, canonicalId: canonical.id, archiveIds: archive.map((r) => r.id), reason, fill, rows: ids };
}

export function planAll(rows: ReconcileRow[]): GroupDecision[] {
  const groups = new Map<string, ReconcileRow[]>();
  for (const r of rows) {
    const key = normalizeEmail(r.email);
    if (!key) continue;
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(r);
  }
  return [...groups.entries()]
    .filter(([, g]) => g.length > 1)
    .map(([key, g]) => planGroup(key, g))
    .sort((a, b) => a.emailKey.localeCompare(b.emailKey));
}
