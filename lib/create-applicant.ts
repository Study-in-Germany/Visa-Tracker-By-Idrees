import type { Applicant, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { buildPublicId, getPublicIdPrefix } from "@/lib/ids";
import { EmailAlreadyRegisteredError, isUniqueViolation, normalizeEmail } from "@/lib/identity/email";

/** Raised when a submission carrying this Idempotency-Key already created an entry (retry / double submit). */
export class SubmissionReplayError extends Error {
  constructor(readonly submissionKey: string) {
    super("This submission was already recorded.");
    this.name = "SubmissionReplayError";
  }
}

type AllocationTransaction = Pick<Prisma.TransactionClient, "$executeRaw" | "$queryRaw"> & {
  applicant: { create(args: { data: Prisma.ApplicantCreateInput }): Promise<Applicant> };
};

type AllocationClient = {
  $connect?: () => Promise<void>;
  $transaction<T>(
    operation: (tx: AllocationTransaction) => Promise<T>,
    options: { isolationLevel: Prisma.TransactionIsolationLevel },
  ): Promise<T>;
};

function isTransientTxError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as { code?: string }).code;
  if (code === "P1017" || code === "P2024" || code === "P1001") return true;
  const message = String((err as { message?: unknown }).message ?? "");
  return /kind:\s*Closed|Server has closed the connection|Connection reset|terminating connection|ECONNRESET|ETIMEDOUT/i.test(message);
}

/**
 * The ONLY way to create an applicant (public form, admin form, CSV import all call this).
 * Guarantees, atomically and across app instances:
 *  - the Tracking ID is unique per embassy (advisory lock + UNIQUE publicId);
 *  - one canonical email owns at most one entry (UNIQUE emailKey; legacy un-keyed duplicates also block);
 *  - a repeated Idempotency-Key never creates a second entry (UNIQUE submissionKey).
 * Throws EmailAlreadyRegisteredError / SubmissionReplayError; callers map them to responses.
 */
export async function createApplicantWithTrackingId(
  input: Omit<Prisma.ApplicantCreateInput, "publicId" | "emailKey" | "submissionKey"> & { consulate: string; submissionKey?: string | null },
  db: AllocationClient = prisma,
) {
  const email = normalizeEmail(input.email);
  const data = { ...input, email, emailKey: email, submissionKey: input.submissionKey || null };
  const prefix = getPublicIdPrefix(data.consulate);
  const pattern = `^${prefix}([0-9]+)$`;

  const runAttempt = () =>
    db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${prefix}))`;

      const [row] = await tx.$queryRaw<{ sequence: bigint }[]>`
        SELECT GREATEST(
          COALESCE(MAX(SUBSTRING("publicId" FROM ${pattern})::bigint), 9999),
          9999
        ) + 1 AS sequence
        FROM "Applicant"
      `;

      if (email) {
        // Entries from before emailKey existed may still hold this address until reconciled.
        const legacy = await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "Applicant"
          WHERE "emailKey" IS NULL AND lower(btrim("email")) = ${email}
            AND "approval" <> 'REJECTED' AND "disabledAt" IS NULL
          LIMIT 1`;
        if (legacy.length > 0) throw new EmailAlreadyRegisteredError();
      }

      return tx.applicant.create({
        data: { ...data, publicId: buildPublicId(data.consulate, row.sequence) },
      });
    }, { isolationLevel: "ReadCommitted" });

  const translate = (err: unknown): never => {
    if (isUniqueViolation(err, "emailKey")) throw new EmailAlreadyRegisteredError();
    if (isUniqueViolation(err, "submissionKey") && data.submissionKey) throw new SubmissionReplayError(data.submissionKey);
    throw err;
  };

  try {
    return await runAttempt();
  } catch (err) {
    if (!isTransientTxError(err)) return translate(err);
    await new Promise((r) => setTimeout(r, 150));
    try {
      await db.$connect?.();
    } catch {
      // ignore reconnect attempt error and let retry decide
    }
    try {
      return await runAttempt();
    } catch (retryErr) {
      return translate(retryErr);
    }
  }
}
