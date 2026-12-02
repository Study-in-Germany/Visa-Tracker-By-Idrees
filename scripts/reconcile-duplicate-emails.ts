/**
 * Legacy duplicate-email reconciliation.
 *
 *   npm run reconcile:emails                         dry run (READ-ONLY, default). Prints the plan.
 *   npm run reconcile:emails -- --out report.json    ...and writes the full JSON report.
 *   npm run reconcile:emails -- --apply              apply (needs migration 11; refuses without --i-have-a-backup)
 *   npm run reconcile:emails -- --resolve KEEP_ID,ARCHIVE_ID[,ARCHIVE_ID] --i-have-a-backup
 *                                                    administrator decision for a FLAGGED group (no field merging)
 *   npm run reconcile:emails -- --rollback <batchId> undo one applied batch from its log
 *
 * Apply never deletes. Archived duplicates keep every row, history event and Tracking ID.
 * Re-running is safe: groups already resolved are no longer duplicates and are skipped.
 */
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { MERGEABLE_FIELDS, planAll, type GroupDecision, type ReconcileRow } from "../lib/identity/reconcile";

const args = process.argv.slice(2);
const flag = (n: string) => args.includes(n);
const opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };

const prisma = new PrismaClient();

const DATE_FIELDS = new Set([
  "waitingListDate", "submissionInviteDate", "documentSubmissionDate", "preliminaryReviewDate",
  "correctionRequestDate", "correctionSubmittedDate", "correctionAcceptedDate", "appointmentInviteDate",
  "appointmentDate", "interviewDate", "decisionDate", "passportDispatchedDate", "passportReceivedDate",
]);

async function loadDuplicateRows(): Promise<ReconcileRow[]> {
  const cols = MERGEABLE_FIELDS.map((f) => `a."${f}"`).join(", ");
  const rows = await prisma.$queryRawUnsafe<any[]>(`
    SELECT a.id, a."publicId", a.name, a.email, a.consulate, a."createdAt", a.approval::text AS approval,
           a."disabledAt", a."emailVerifiedAt", ${cols},
           (SELECT count(*)::int FROM "AuthSession" s WHERE s."applicantId" = a.id) AS "sessionCount",
           (SELECT count(*)::int FROM "Listing" l WHERE l."ownerId" = a.id) AS "listingCount"
    FROM "Applicant" a
    WHERE a.email IS NOT NULL AND btrim(a.email) <> ''
      AND lower(btrim(a.email)) IN (
        SELECT lower(btrim(email)) FROM "Applicant"
        WHERE email IS NOT NULL AND btrim(email) <> '' GROUP BY 1 HAVING count(*) > 1)`);
  return rows.map((r) => ({
    id: r.id, publicId: r.publicId, name: r.name, email: r.email, consulate: r.consulate,
    createdAt: r.createdAt, approval: r.approval, disabledAt: r.disabledAt, emailVerifiedAt: r.emailVerifiedAt,
    sessionCount: r.sessionCount, listingCount: r.listingCount,
    fields: Object.fromEntries(MERGEABLE_FIELDS.map((f) => [f, r[f] ?? null])),
  }));
}

function describe(d: GroupDecision, byId: Map<string, ReconcileRow>) {
  const label = (id: string) => { const r = byId.get(id)!; return `${r.publicId}${r.fields.university ? ` (${r.fields.university})` : ""}`; };
  const base = { emailKey: maskEmail(d.emailKey), kind: d.kind, reason: d.reason, entries: d.rows.map(label) };
  if (d.kind === "SINGLE") return { ...base, keep: label(d.canonicalId) };
  if (d.kind === "RESOLVED") {
    return { ...base, keep: label(d.canonicalId), archive: d.archiveIds.map(label), fill: d.fill.map((f) => `${f.field} <- ${label(f.fromId)}`) };
  }
  return base;
}

// Reports may be shared; do not print full addresses.
const maskEmail = (e: string) => e.replace(/^(.).*(@.*)$/, "$1***$2");

async function applyPlan(plan: GroupDecision[], byId: Map<string, ReconcileRow>) {
  const batchId = randomUUID();
  let archived = 0, keyed = 0, filled = 0;
  for (const d of plan) {
    if (d.kind !== "RESOLVED" && d.kind !== "SINGLE") continue;
    await prisma.$transaction(async (tx) => {
      // Re-verify state inside the transaction: abort this group if anything moved since the dry run.
      const ids = d.rows;
      const live = await tx.$queryRawUnsafe<any[]>(`SELECT id, approval::text AS approval, "disabledAt", "emailKey" FROM "Applicant" WHERE id = ANY($1) FOR UPDATE`, ids);
      for (const id of ids) {
        const was = byId.get(id)!; const now = live.find((l) => l.id === id);
        if (!now || now.approval !== was.approval || (now.disabledAt ? 1 : 0) !== (was.disabledAt ? 1 : 0)) {
          throw new Error(`state changed for ${was.publicId}; re-run the dry run`);
        }
      }
      const canonical = byId.get(d.canonicalId)!;
      if (d.kind === "RESOLVED") {
        const merged: Record<string, unknown> = {};
        for (const f of d.fill) {
          const v = DATE_FIELDS.has(f.field) ? new Date(f.value as any) : f.value;
          await tx.$executeRawUnsafe(`UPDATE "Applicant" SET "${f.field}" = $1 WHERE id = $2 AND "${f.field}" IS NULL`, v, d.canonicalId);
          merged[f.field] = { to: f.value instanceof Date ? f.value.toISOString() : f.value, fromId: f.fromId };
          filled++;
        }
        for (const archiveId of d.archiveIds) {
          const a = byId.get(archiveId)!;
          await tx.$executeRawUnsafe(
            `UPDATE "Applicant" SET approval = 'REJECTED', "disabledAt" = now(), "sessionVersion" = "sessionVersion" + 1, "emailKey" = NULL WHERE id = $1`, archiveId);
          await tx.$executeRawUnsafe(
            `UPDATE "AuthSession" SET "revokedAt" = now(), "revokedReason" = 'EMAIL_RECONCILED' WHERE "applicantId" = $1 AND "revokedAt" IS NULL`, archiveId);
          await tx.$executeRawUnsafe(
            `INSERT INTO "EmailReconciliation" (id, "batchId", action, "emailKey", "canonicalId", "archivedId", reason, previous, merged)
             VALUES ($1, $2, 'ARCHIVED', $3, $4, $5, $6, $7::jsonb, $8::jsonb)`,
            randomUUID(), batchId, d.emailKey, d.canonicalId, archiveId, d.reason,
            JSON.stringify({ approval: a.approval, disabledAt: a.disabledAt }),
            JSON.stringify(archiveId === d.archiveIds[0] ? merged : {}));
          archived++;
        }
      }
      await tx.$executeRawUnsafe(`UPDATE "Applicant" SET "emailKey" = $1 WHERE id = $2 AND "emailKey" IS NULL`, d.emailKey, canonical.id);
      keyed++;
    });
  }
  // Flag what was left alone so administrators can find it later.
  for (const d of plan.filter((p) => p.kind === "FLAGGED")) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "EmailReconciliation" (id, "batchId", action, "emailKey", reason, previous, merged)
       SELECT $1, $2, 'FLAGGED', $3, $4, '{}'::jsonb, '{}'::jsonb
       WHERE NOT EXISTS (SELECT 1 FROM "EmailReconciliation" WHERE action = 'FLAGGED' AND "emailKey" = $3 AND "rolledBackAt" IS NULL)`,
      randomUUID(), batchId, d.emailKey, d.reason);
  }
  // Backfill every remaining non-duplicated email (e.g. rows written between the migration and this run).
  const backfilled = await prisma.$executeRawUnsafe(`
    UPDATE "Applicant" a SET "emailKey" = lower(btrim(a.email))
    WHERE a."emailKey" IS NULL AND a.email IS NOT NULL AND btrim(a.email) <> ''
      AND a.approval <> 'REJECTED' AND a."disabledAt" IS NULL
      AND (SELECT count(*) FROM "Applicant" b WHERE b.id <> a.id AND lower(btrim(b.email)) = lower(btrim(a.email))
             AND b.approval <> 'REJECTED' AND b."disabledAt" IS NULL) = 0`);
  console.log(`\nAPPLIED batch ${batchId}: archived ${archived}, canonical keys set ${keyed}, fields filled ${filled}, other keys backfilled ${backfilled}.`);
  console.log(`Undo with: npm run reconcile:emails -- --rollback ${batchId}`);
}

async function rollback(batchId: string) {
  const logs = await prisma.$queryRawUnsafe<any[]>(
    `SELECT * FROM "EmailReconciliation" WHERE "batchId" = $1 AND action = 'ARCHIVED' AND "rolledBackAt" IS NULL`, batchId);
  if (logs.length === 0) { console.log("Nothing to roll back for that batch."); return; }
  await prisma.$transaction(async (tx) => {
    for (const l of logs) {
      const prev = l.previous as { approval: string; disabledAt: string | null };
      await tx.$executeRawUnsafe(`UPDATE "Applicant" SET approval = $1::"ApprovalState", "disabledAt" = $2 WHERE id = $3`, prev.approval, prev.disabledAt ? new Date(prev.disabledAt) : null, l.archivedId);
      for (const [field, info] of Object.entries((l.merged ?? {}) as Record<string, { to: string }>)) {
        const to = DATE_FIELDS.has(field) ? new Date(info.to) : info.to;
        await tx.$executeRawUnsafe(`UPDATE "Applicant" SET "${field}" = NULL WHERE id = $1 AND "${field}" = $2`, l.canonicalId, to);
      }
      await tx.$executeRawUnsafe(`UPDATE "EmailReconciliation" SET "rolledBackAt" = now() WHERE id = $1`, l.id);
    }
  });
  console.log(`Rolled back ${logs.length} archived entr${logs.length === 1 ? "y" : "ies"}. Canonical emailKey values were kept (harmless: they still point at one entry each).`);
}

async function main() {
  const rb = opt("--rollback");
  if (rb) return rollback(rb);

  const rows = await loadDuplicateRows();
  const byId = new Map(rows.map((r) => [r.id, r]));
  const forced = opt("--resolve");
  if (forced) {
    if (!flag("--i-have-a-backup")) throw new Error("Refusing to resolve without --i-have-a-backup.");
    const [keepPid, ...archivePids] = forced.split(",").map((s) => s.trim().toUpperCase());
    const pick = (pid: string) => rows.find((r) => r.publicId === pid) ?? (() => { throw new Error(`${pid} is not part of a duplicate-email group`); })();
    const keep = pick(keepPid);
    const archive = archivePids.map(pick);
    if (archive.length === 0 || archive.some((a) => a.email.trim().toLowerCase() !== keep.email.trim().toLowerCase())) {
      throw new Error("All entries in --resolve must share one email and at least one must be archived.");
    }
    const group = rows.filter((r) => r.email.trim().toLowerCase() === keep.email.trim().toLowerCase());
    if (archive.some((a) => a.listingCount > 0)) throw new Error("Refusing to archive an entry that owns marketplace listings.");
    const others = group.filter((g) => g.id !== keep.id && !archive.some((a) => a.id === g.id) && g.approval !== "REJECTED" && !g.disabledAt);
    if (others.length) throw new Error(`Group also contains ${others.map((o) => o.publicId).join(", ")}; list every entry you want archived.`);
    const decision: GroupDecision = {
      kind: "RESOLVED", emailKey: keep.email.trim().toLowerCase(), canonicalId: keep.id, archiveIds: archive.map((a) => a.id),
      reason: "Administrator decision (--resolve).", fill: [], rows: group.map((g) => g.id),
    };
    console.log(JSON.stringify(describe(decision, byId), null, 2));
    return applyPlan([decision], byId);
  }
  const plan = planAll(rows);
  const summary = {
    mode: flag("--apply") ? "APPLY" : "DRY RUN (read-only)",
    duplicateGroups: plan.length,
    entriesInvolved: rows.length,
    single: plan.filter((p) => p.kind === "SINGLE").length,
    noActive: plan.filter((p) => p.kind === "NO_ACTIVE").length,
    resolved: plan.filter((p) => p.kind === "RESOLVED").length,
    flaggedForAdminReview: plan.filter((p) => p.kind === "FLAGGED").length,
  };
  const report = { generatedAt: new Date().toISOString(), summary, groups: plan.map((d) => describe(d, byId)) };
  console.log(JSON.stringify(report, null, 2));
  const out = opt("--out");
  if (out) { writeFileSync(out, JSON.stringify(report, null, 2)); console.log(`\nReport written to ${out}`); }

  if (flag("--apply")) {
    if (!flag("--i-have-a-backup")) throw new Error("Refusing to apply without --i-have-a-backup (take a Neon branch/PITR snapshot first).");
    await applyPlan(plan, byId);
  } else {
    console.log("\nDry run only. Nothing was written.");
  }
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
