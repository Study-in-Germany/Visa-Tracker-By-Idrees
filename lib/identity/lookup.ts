import type { Prisma } from "@prisma/client";
import { normalizeEmail } from "./email";

/**
 * Where-clause matching the entry (normally exactly one) that owns an email.
 * Primary path is the UNIQUE emailKey. The second branch only matches legacy rows that predate emailKey and
 * are still awaiting reconciliation; it disappears in practice once `npm run reconcile:emails` has run.
 */
export function emailIdentityWhere(email: string): Prisma.ApplicantWhereInput {
  const key = normalizeEmail(email) ?? "";
  return {
    OR: [
      { emailKey: key },
      { emailKey: null, email: { equals: key, mode: "insensitive" } },
    ],
  };
}
