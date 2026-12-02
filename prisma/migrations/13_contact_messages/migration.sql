-- Public contact messages. Strictly additive and idempotent: creates new objects only and touches no existing table or row.

DO $$ BEGIN
  CREATE TYPE "ContactCategory" AS ENUM ('GENERAL', 'UNIVERSITIES', 'VISA_TRACKER', 'GERMAN_CLASSES', 'ACCOMMODATION', 'TECHNICAL', 'FEEDBACK', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ContactStatus" AS ENUM ('NEW', 'READ', 'RESOLVED', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ContactNotifyStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'SKIPPED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "ContactMessage" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "category" "ContactCategory" NOT NULL,
  "subject" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "status" "ContactStatus" NOT NULL DEFAULT 'NEW',
  "notifyStatus" "ContactNotifyStatus" NOT NULL DEFAULT 'PENDING',
  "notifyAttempts" INTEGER NOT NULL DEFAULT 0,
  "notifyError" TEXT,
  "notifiedAt" TIMESTAMP(3),
  "idempotencyKey" TEXT NOT NULL,
  "contentHash" TEXT NOT NULL,
  "submitterHash" TEXT,
  "readAt" TIMESTAMP(3),
  "resolvedAt" TIMESTAMP(3),
  "archivedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ContactMessage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ContactMessage_idempotencyKey_key" ON "ContactMessage"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "ContactMessage_status_createdAt_idx" ON "ContactMessage"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "ContactMessage_contentHash_createdAt_idx" ON "ContactMessage"("contentHash", "createdAt");
