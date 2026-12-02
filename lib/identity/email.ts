/**
 * Canonical email identity. This is the ONLY place that decides when two email strings are "the same student".
 *
 * Policy: trim surrounding whitespace and lowercase. We deliberately do NOT fold Gmail dots or `+tags`:
 * doing so would merge distinct mailboxes at other providers and change where mail is delivered.
 * The result is stored in Applicant.emailKey, which carries the database UNIQUE constraint.
 */
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const key = raw.trim().toLowerCase();
  return key.length > 0 ? key : null;
}

export function isPlausibleEmail(raw: string | null | undefined): boolean {
  const key = normalizeEmail(raw);
  return key !== null && key.length <= 254 && EMAIL_SHAPE.test(key);
}

/** Thrown by applicant creation / email change when another entry already owns the canonical email. */
export class EmailAlreadyRegisteredError extends Error {
  readonly code = "EMAIL_ALREADY_REGISTERED";
  constructor() {
    super("An entry is already registered with this email address.");
    this.name = "EmailAlreadyRegisteredError";
  }
}

/** True when a Prisma/driver error is a unique-constraint violation on the given column. */
export function isUniqueViolation(err: unknown, column: string): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; meta?: { target?: unknown }; message?: string };
  if (e.code !== "P2002") return false;
  const target = e.meta?.target;
  if (Array.isArray(target)) return target.some((t) => String(t).includes(column));
  if (typeof target === "string") return target.includes(column);
  return String(e.message ?? "").includes(column);
}
