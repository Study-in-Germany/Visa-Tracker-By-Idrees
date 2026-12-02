import nodemailer, { type Transporter } from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";

/**
 * Marketing transport abstraction. Today there is one implementation (SMTP via Nodemailer);
 * SES/Brevo/Resend/Postmark adapters implement the same interface and are selected with BROADCAST_TRANSPORT.
 * This stream is intentionally separate from lib/email/transporter.ts, which carries OTP and account mail.
 */
export type OutboundMessage = {
  fromName: string;
  fromEmail: string;
  replyTo?: string | null;
  to: string;
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
};

export type SendResult = { messageId: string; response?: string };

export type FailureKind = "retry" | "permanent" | "hard_bounce" | "auth" | "uncertain";

export interface MailTransport {
  readonly name: string;
  isConfigured(): boolean;
  send(msg: OutboundMessage): Promise<SendResult>;
  verify(): Promise<{ ok: boolean; error?: string }>;
  /** Maximum sends per second the provider tolerates; the worker paces itself accordingly. */
  readonly maxPerSecond: number;
}

type Cfg = { host: string; port: number; secure: boolean; user: string; pass: string };

function smtpConfig(): Cfg | null {
  // Dedicated marketing credentials win; otherwise reuse the account SMTP (documented as a deliverability risk).
  const user = (process.env.BROADCAST_SMTP_USER || process.env.SMTP_USER || process.env.GMAIL_USER || "").trim();
  const pass = (process.env.BROADCAST_SMTP_PASS || process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || "").trim();
  if (!user || !pass) return null;
  const host = (process.env.BROADCAST_SMTP_HOST || process.env.SMTP_HOST || "smtp.gmail.com").trim();
  const port = Number(process.env.BROADCAST_SMTP_PORT || process.env.SMTP_PORT || "587") || 587;
  const secure = process.env.BROADCAST_SMTP_SECURE ? process.env.BROADCAST_SMTP_SECURE === "true" : port === 465;
  return { host, port, secure, user, pass };
}

const g = globalThis as unknown as { vtBroadcastTransporter?: { key: string; t: Transporter<SMTPTransport.SentMessageInfo> } };

function pooled(cfg: Cfg): Transporter<SMTPTransport.SentMessageInfo> {
  const key = `${cfg.host}:${cfg.port}:${cfg.secure}:${cfg.user}`;
  if (g.vtBroadcastTransporter?.key === key) return g.vtBroadcastTransporter.t;
  const t = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    requireTLS: !cfg.secure,
    tls: { rejectUnauthorized: true, minVersion: "TLSv1.2" },
    // One pooled set of connections is reused across the whole batch instead of reconnecting per recipient.
    pool: true,
    maxConnections: Number(process.env.BROADCAST_SMTP_CONNECTIONS || 2),
    maxMessages: 100,
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 30_000,
    auth: { user: cfg.user, pass: cfg.pass },
  });
  g.vtBroadcastTransporter = { key, t };
  return t;
}

export const smtpTransport: MailTransport = {
  name: "smtp",
  maxPerSecond: Number(process.env.BROADCAST_SMTP_MAX_PER_SECOND || 2),
  isConfigured: () => smtpConfig() !== null,
  async send(msg) {
    const cfg = smtpConfig();
    if (!cfg) throw Object.assign(new Error("SMTP credentials are not configured."), { code: "ENOCONFIG" });
    const info = await pooled(cfg).sendMail({
      from: { name: msg.fromName, address: msg.fromEmail },
      replyTo: msg.replyTo || undefined,
      // Exactly one recipient per message: the audience is never exposed in To/Cc.
      to: msg.to,
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
      headers: msg.headers,
    });
    return { messageId: info.messageId || "", response: typeof info.response === "string" ? info.response.slice(0, 200) : undefined };
  },
  async verify() {
    const cfg = smtpConfig();
    if (!cfg) return { ok: false, error: "SMTP credentials are not configured." };
    try {
      await pooled(cfg).verify();
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "SMTP verification failed." };
    }
  },
};

/** Selects the transport. Additional providers register here. */
export function getTransport(): MailTransport {
  const name = (process.env.BROADCAST_TRANSPORT || "smtp").toLowerCase();
  if (name !== "smtp") console.warn(`[broadcast] Unknown BROADCAST_TRANSPORT "${name}", falling back to smtp.`);
  return smtpTransport;
}

/** The SMTP username, used to restrict which From domains a sender identity may use. */
export function smtpAccountDomain(): string | null {
  const user = smtpConfig()?.user || "";
  return user.includes("@") ? user.split("@")[1].toLowerCase() : null;
}

/**
 * Classify a provider error so the worker never blindly resends a message that may have been accepted.
 *  - hard_bounce: 550/551/553/554 "user unknown / mailbox unavailable" → suppress the address
 *  - permanent:   other 5xx → fail without retry
 *  - retry:       connection failures before the message was transmitted, 4xx deferrals
 *  - auth:        credentials rejected → pause the campaign
 *  - uncertain:   timeout/reset while the message body may have been sent → do NOT resend automatically
 */
export function classifyFailure(err: unknown): { kind: FailureKind; message: string; code?: number } {
  const e = (err ?? {}) as { code?: string; responseCode?: number; command?: string; response?: string; message?: string };
  const message = String(e.response || e.message || "Send failed").slice(0, 300);
  const rc = Number(e.responseCode || 0);
  const code = String(e.code || "");
  if (code === "EAUTH" || rc === 535 || rc === 534) return { kind: "auth", message, code: rc || undefined };
  if (code === "ENOCONFIG") return { kind: "auth", message };
  if (rc >= 500) {
    if ([550, 551, 553, 554].includes(rc) && /user|mailbox|recipient|address|exist|unknown|invalid/i.test(message)) return { kind: "hard_bounce", message, code: rc };
    return { kind: "permanent", message, code: rc };
  }
  if (rc >= 400) return { kind: "retry", message, code: rc };
  const duringData = e.command === "DATA" || e.command === "DATA END" || e.command === "CONN"; // CONN = connection dropped mid-session
  if (["ETIMEDOUT", "ECONNRESET", "ESOCKET", "EPIPE"].includes(code)) {
    if (e.command === "CONN" && /greeting|connect/i.test(message)) return { kind: "retry", message };
    return duringData || code === "ECONNRESET" || code === "ESOCKET" || code === "ETIMEDOUT" ? { kind: "uncertain", message } : { kind: "retry", message };
  }
  if (["ECONNECTION", "ECONNREFUSED", "ENOTFOUND", "EDNS"].includes(code)) return { kind: "retry", message };
  if (code === "EENVELOPE" || code === "EMESSAGE") return { kind: "permanent", message };
  return { kind: "retry", message };
}
