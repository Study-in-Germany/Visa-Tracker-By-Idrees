import { adminLinkEmail, adminNoticeEmail } from "@/lib/email/templates";
import { isSmtpConfigured, sendMailWithRetry } from "@/lib/email/transporter";

export type AdminLinkKind = "verify-email" | "reset-password";

function siteUrl(): string {
  return (process.env.SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
}

export function buildAdminLink(kind: AdminLinkKind, token: string): string {
  return `${siteUrl()}/admin/${kind}?token=${encodeURIComponent(token)}`;
}

/**
 * Sends a single-use link straight through SMTP. Deliberately bypasses EmailJob so the token is never
 * persisted in plaintext. Returns false (never throws) when mail cannot be delivered.
 */
export async function sendAdminLinkEmail(opts: {
  to: string;
  name?: string | null;
  kind: AdminLinkKind;
  token: string;
  expiresMinutes: number;
}): Promise<boolean> {
  if (!isSmtpConfigured()) return false;
  const link = buildAdminLink(opts.kind, opts.token);
  const { subject, html, text } = adminLinkEmail({ name: opts.name, kind: opts.kind, link, expiresMinutes: opts.expiresMinutes });
  try {
    await sendMailWithRetry({ to: opts.to, subject, html, text });
    return true;
  } catch {
    return false;
  }
}

export type AdminNoticeEvent = "created" | "password_reset_by_admin" | "password_changed" | "role_changed" | "suspended" | "activated" | "sessions_revoked";

const NOTICE_TEXT: Record<AdminNoticeEvent, { subject: string; body: string }> = {
  created: { subject: "Your Visa Tracker administrator account was created", body: "An administrator account was created for this email address. Sign in at the admin login page with the password you were given. If it was temporary you will be asked to choose your own." },
  password_reset_by_admin: { subject: "Your administrator password was reset", body: "Another administrator reset your password and signed you out of every device. Use the new password you were given to sign in." },
  password_changed: { subject: "Your administrator password was changed", body: "The password for your administrator account was changed and other sessions were signed out." },
  role_changed: { subject: "Your administrator role changed", body: "Your role or permissions on the Visa Tracker admin panel were changed. You were signed out so the change takes effect." },
  suspended: { subject: "Your administrator account was suspended", body: "Your administrator account was suspended and you were signed out. Contact a super administrator if you think this is a mistake." },
  activated: { subject: "Your administrator account was reactivated", body: "Your administrator account is active again. You can sign in with your email and password." },
  sessions_revoked: { subject: "Your administrator sessions were revoked", body: "All of your administrator sessions were signed out by an administrator." },
};

/** Best-effort security notice to the affected administrator. Never contains a password or token. Never throws. */
export async function sendAdminNoticeEmail(opts: { to: string; name?: string | null; event: AdminNoticeEvent }): Promise<boolean> {
  if (!isSmtpConfigured()) return false;
  const t = NOTICE_TEXT[opts.event];
  try {
    const mail = adminNoticeEmail({ name: opts.name, subject: t.subject, body: t.body });
    await sendMailWithRetry({ to: opts.to, subject: mail.subject, text: mail.text, html: mail.html });
    return true;
  } catch {
    return false;
  }
}
