-- One email = one student identity. Strictly additive and idempotent: no row is updated except the new
-- nullable columns, and no existing Tracking ID, date, status, session or credential is touched.
--
-- "emailKey" is trim+lowercase of "email" and carries the UNIQUE constraint. Postgres allows many NULLs, so:
--   * entries without an email are unaffected;
--   * legacy duplicate groups keep emailKey NULL until `npm run reconcile:emails` resolves them
--     (the application still refuses to create a NEW entry for an email held by a legacy entry).

ALTER TABLE "Applicant" ADD COLUMN IF NOT EXISTS "emailKey" TEXT;
ALTER TABLE "Applicant" ADD COLUMN IF NOT EXISTS "submissionKey" TEXT;

-- Backfill only emails held by exactly one entry, so the unique index can never fail on existing data.
UPDATE "Applicant" a
SET "emailKey" = lower(btrim(a."email"))
WHERE a."emailKey" IS NULL
  AND a."email" IS NOT NULL AND btrim(a."email") <> ''
  AND NOT EXISTS (
    SELECT 1 FROM "Applicant" b
    WHERE b."id" <> a."id" AND lower(btrim(b."email")) = lower(btrim(a."email"))
  );

CREATE UNIQUE INDEX IF NOT EXISTS "Applicant_emailKey_key" ON "Applicant"("emailKey");
CREATE UNIQUE INDEX IF NOT EXISTS "Applicant_submissionKey_key" ON "Applicant"("submissionKey");

CREATE TABLE IF NOT EXISTS "EmailReconciliation" (
  "id" TEXT NOT NULL,
  "batchId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "emailKey" TEXT NOT NULL,
  "canonicalId" TEXT,
  "archivedId" TEXT,
  "reason" TEXT NOT NULL,
  "previous" JSONB NOT NULL DEFAULT '{}',
  "merged" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "rolledBackAt" TIMESTAMP(3),
  CONSTRAINT "EmailReconciliation_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "EmailReconciliation_batchId_idx" ON "EmailReconciliation"("batchId");
CREATE INDEX IF NOT EXISTS "EmailReconciliation_emailKey_idx" ON "EmailReconciliation"("emailKey");

-- Rollback (manual, only if ever needed):
--   DROP INDEX IF EXISTS "Applicant_emailKey_key"; DROP INDEX IF EXISTS "Applicant_submissionKey_key";
--   ALTER TABLE "Applicant" DROP COLUMN IF EXISTS "emailKey", DROP COLUMN IF EXISTS "submissionKey";
--   DROP TABLE IF EXISTS "EmailReconciliation";
-- Entries archived by reconciliation must first be restored with `npm run reconcile:emails -- --rollback <batchId>`.
