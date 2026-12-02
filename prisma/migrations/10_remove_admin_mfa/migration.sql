-- Administrator MFA/TOTP removed: sign-in is email + password only.
-- Only obsolete authenticator data is removed. Accounts, passwords, roles and sessions are untouched.
-- The unused AuthGrantPurpose enum values are left in place (Postgres cannot drop enum values safely).

DROP TABLE IF EXISTS "AdminRecoveryCode";

ALTER TABLE "AdminUser"
  DROP COLUMN IF EXISTS "totpSecretEnc",
  DROP COLUMN IF EXISTS "totpEnabledAt",
  DROP COLUMN IF EXISTS "mfaUpdatedAt",
  DROP COLUMN IF EXISTS "pendingTotpSecretEnc",
  DROP COLUMN IF EXISTS "pendingTotpExpiresAt";

ALTER TABLE "AuthSession" DROP COLUMN IF EXISTS "mfaVerifiedAt";

-- Outstanding MFA grants are meaningless now.
DELETE FROM "AuthGrant" WHERE "purpose"::text IN ('ADMIN_MFA_CHALLENGE', 'ADMIN_MFA_ENROLL');
