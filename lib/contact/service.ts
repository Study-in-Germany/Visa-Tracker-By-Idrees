import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { isSmtpConfigured, sendMailWithRetry } from "@/lib/email/transporter";
import { contactNotificationEmail, type ContactEmail, type ContactEmailInput } from "./email";
import { contactFingerprintSource, type ContactSubmitInput } from "./validation";

export const contactHashOf = (email: string, message: string) =>
  createHash("sha256").update(contactFingerprintSource(email, message)).digest("hex");

/** Same person, same words, within this window: treated as an accidental double submit. */
const DUPLICATE_WINDOW_MS = 24 * 60 * 60_000;

/** Who is told about new inquiries. Never sent to the browser. */
export function getNotifyRecipient(): string | null {
  const candidates = [process.env.CONTACT_NOTIFY_EMAIL, process.env.SEED_ADMIN_EMAIL, process.env.SMTP_USER, process.env.GMAIL_USER];
  for (const c of candidates) {
    const v = (c ?? "").trim();
    if (v && v.includes("@")) return v;
  }
  return null;
}

/** The slice of the database client this module uses; injectable so the logic is testable without a database. */
export type ContactDb = Pick<typeof prisma, "contactMessage">;

export type MailSender = (msg: { to: string; subject: string; html: string; text: string; replyTo?: string }) => Promise<unknown>;

export type NotifyOutcome = "SENT" | "FAILED" | "SKIPPED";

/**
 * Emails the administrator about a stored inquiry and records the delivery result on the row.
 * The inquiry itself is never affected: a failure only changes `notifyStatus`, so it stays visible in the dashboard.
 * `send` / `isConfigured` are injectable so tests never touch a real mail server.
 */
export async function notifyAdminOfContact(
  id: string,
  opts: { send?: MailSender; isConfigured?: () => boolean; recipient?: string | null; db?: ContactDb } = {}
): Promise<NotifyOutcome> {
  const db = opts.db ?? prisma;
  const row = await db.contactMessage.findUnique({ where: { id } });
  if (!row) throw new Error("Message not found.");

  const record = (notifyStatus: NotifyOutcome, error: string | null) =>
    db.contactMessage.update({
      where: { id },
      data: {
        notifyStatus,
        notifyError: error,
        notifyAttempts: { increment: 1 },
        notifiedAt: notifyStatus === "SENT" ? new Date() : row.notifiedAt,
      },
    });

  const recipient = opts.recipient === undefined ? getNotifyRecipient() : opts.recipient;
  if (!(opts.isConfigured ?? isSmtpConfigured)()) {
    await record("SKIPPED", "Email (SMTP) is not configured on the server.");
    return "SKIPPED";
  }
  if (!recipient) {
    await record("SKIPPED", "No notification recipient is configured (CONTACT_NOTIFY_EMAIL).");
    return "SKIPPED";
  }

  const mail: ContactEmail = contactNotificationEmail(row as ContactEmailInput);
  try {
    await (opts.send ?? sendMailWithRetry)({ to: recipient, subject: mail.subject, html: mail.html, text: mail.text, replyTo: mail.replyTo });
    await record("SENT", null);
    return "SENT";
  } catch (err) {
    console.error("[contact] notification failed:", err instanceof Error ? err.message : err);
    await record("FAILED", (err instanceof Error ? err.message : "Unknown error").slice(0, 300));
    return "FAILED";
  }
}

export type ContactSubmitResult =
  | { ok: true; id: string; replay: boolean; notify: NotifyOutcome | "NONE" }
  | { ok: false; status: 400 | 409; error: string; code: string };

/**
 * Stores a public inquiry first, then notifies the administrator. Safe to retry: the idempotency key and a
 * 24-hour content fingerprint return the existing row instead of creating a second one.
 */
export async function submitContactMessage(
  input: ContactSubmitInput,
  ctx: { ipHash: string | null; send?: MailSender; isConfigured?: () => boolean; db?: ContactDb }
): Promise<ContactSubmitResult> {
  const db = ctx.db ?? prisma;
  const contentHash = contactHashOf(input.email, input.message);

  const existing = () =>
    db.contactMessage.findFirst({
      where: {
        OR: [
          { idempotencyKey: input.idempotencyKey },
          { contentHash, createdAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) } },
        ],
      },
      select: { id: true, idempotencyKey: true },
    });

  const prior = await existing();
  if (prior) return { ok: true, id: prior.id, replay: true, notify: "NONE" };

  let id: string;
  try {
    const created = await db.contactMessage.create({
      data: {
        name: input.name,
        email: input.email,
        category: input.category as never,
        subject: input.subject,
        message: input.message,
        idempotencyKey: input.idempotencyKey,
        contentHash,
        submitterHash: ctx.ipHash,
      },
      select: { id: true },
    });
    id = created.id;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const again = await existing();
      if (again) return { ok: true, id: again.id, replay: true, notify: "NONE" };
    }
    throw e;
  }

  // The inquiry is committed; whatever happens to the email, the visitor's message is safe.
  let notify: NotifyOutcome = "FAILED";
  try {
    notify = await notifyAdminOfContact(id, { send: ctx.send, isConfigured: ctx.isConfigured, db });
  } catch (err) {
    console.error("[contact] could not record notification result:", err instanceof Error ? err.message : err);
  }
  return { ok: true, id, replay: false, notify };
}
