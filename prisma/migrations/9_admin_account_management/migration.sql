-- Additive migration: administrator account management, configurable MFA policy support.
-- Preserves every existing row. No drops, truncations or rewrites of credentials.

ALTER TABLE "AdminUser"
  ADD COLUMN IF NOT EXISTS "name" TEXT,
  ADD COLUMN IF NOT EXISTS "emailVerifiedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "lastLoginAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "permissions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "createdById" TEXT,
  ADD COLUMN IF NOT EXISTS "pendingTotpSecretEnc" TEXT,
  ADD COLUMN IF NOT EXISTS "pendingTotpExpiresAt" TIMESTAMP(3);

ALTER TYPE "AuthGrantPurpose" ADD VALUE IF NOT EXISTS 'ADMIN_PASSWORD_RESET';
ALTER TYPE "AuthGrantPurpose" ADD VALUE IF NOT EXISTS 'ADMIN_EMAIL_VERIFY';

-- Accounts that existed before this migration are already trusted: mark their email verified.
UPDATE "AdminUser" SET "emailVerifiedAt" = "createdAt" WHERE "emailVerifiedAt" IS NULL;

-- Roles are NOT rewritten here: builds still running the previous release only understand role 'ADMIN'.
-- `scripts/sync-admin.ts` (run on every build) promotes the oldest active administrator to SUPER_ADMIN
-- when none exists; `npm run admin:promote -- <email>` does it by hand.

-- Repair half-finished MFA enrollment (enabled flag without a stored secret) so it cannot lock anyone out.
UPDATE "AdminUser" SET "totpEnabledAt" = NULL WHERE "totpEnabledAt" IS NOT NULL AND "totpSecretEnc" IS NULL;
