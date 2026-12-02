import { createHmac, timingSafeEqual, randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";

export function siteUrl(): string {
  return (process.env.SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
}

export type BroadcastLimits = {
  maxRecipientsPerCampaign: number;
  emailsPerHour: number;
  emailsPerDay: number;
  batchSize: number;
  concurrency: number;
  maxConcurrentCampaigns: number;
  maxImportRows: number;
  maxImageMb: number;
  maxResourceMb: number;
  maxStorageMb: number;
  trackClicks: boolean;
  timezone: string;
};

const envNum = (k: string, d: number) => {
  const n = Number(process.env[k]);
  return Number.isFinite(n) && n > 0 ? n : d;
};

/** Defaults are deliberately conservative: sensible for a personal/Workspace SMTP account and new sender domains. */
export function defaultLimits(): BroadcastLimits {
  return {
    maxRecipientsPerCampaign: envNum("BROADCAST_MAX_RECIPIENTS", 5000),
    emailsPerHour: envNum("BROADCAST_EMAILS_PER_HOUR", 150),
    emailsPerDay: envNum("BROADCAST_EMAILS_PER_DAY", 400),
    batchSize: envNum("BROADCAST_BATCH_SIZE", 20),
    concurrency: envNum("BROADCAST_CONCURRENCY", 3),
    maxConcurrentCampaigns: envNum("BROADCAST_MAX_CONCURRENT_CAMPAIGNS", 2),
    maxImportRows: envNum("BROADCAST_MAX_IMPORT_ROWS", 20000),
    maxImageMb: envNum("BROADCAST_MAX_IMAGE_MB", 10),
    maxResourceMb: envNum("BROADCAST_MAX_RESOURCE_MB", 50),
    maxStorageMb: envNum("BROADCAST_MAX_STORAGE_MB", 5000),
    trackClicks: process.env.BROADCAST_TRACK_CLICKS === "true",
    timezone: process.env.BROADCAST_TIMEZONE || process.env.TZ || "UTC",
  };
}

export async function getLimits(): Promise<BroadcastLimits> {
  const d = defaultLimits();
  try {
    const row = await prisma.emailSetting.findUnique({ where: { key: "limits" } });
    const v = (row?.value ?? {}) as Partial<BroadcastLimits>;
    return { ...d, ...pickLimits(v) };
  } catch {
    return d;
  }
}

/** Only known keys with sane values pass through, so a stored/posted object can never inject odd settings. */
export function pickLimits(v: Partial<BroadcastLimits>): Partial<BroadcastLimits> {
  const out: Partial<BroadcastLimits> = {};
  const n = (k: keyof BroadcastLimits, min: number, max: number) => {
    const x = Number(v[k]);
    if (v[k] !== undefined && Number.isFinite(x) && x >= min && x <= max) (out as any)[k] = Math.round(x);
  };
  n("maxRecipientsPerCampaign", 1, 100000); n("emailsPerHour", 1, 100000); n("emailsPerDay", 1, 1000000);
  n("batchSize", 1, 200); n("concurrency", 1, 10); n("maxConcurrentCampaigns", 1, 10);
  n("maxImportRows", 100, 100000); n("maxImageMb", 1, 50); n("maxResourceMb", 1, 500); n("maxStorageMb", 100, 1000000);
  if (typeof v.trackClicks === "boolean") out.trackClicks = v.trackClicks;
  if (typeof v.timezone === "string") {
    try { new Intl.DateTimeFormat("en", { timeZone: v.timezone }); out.timezone = v.timezone; } catch { /* ignore invalid zone */ }
  }
  return out;
}

// ───────────── Signed tokens (HMAC, derived from AUTH_SECRET) ─────────────

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET is not set.");
  return s;
}

const b64u = (b: Buffer | string) => Buffer.from(b).toString("base64url");

export function signClick(recipientId: string, url: string): string {
  const u = b64u(url);
  const sig = createHmac("sha256", secret()).update(`click:${recipientId}:${u}`).digest("base64url").slice(0, 32);
  return `${recipientId}.${u}.${sig}`;
}

export function verifyClick(token: string): { recipientId: string; url: string } | null {
  const [recipientId, u, sig] = token.split(".");
  if (!recipientId || !u || !sig) return null;
  const expected = createHmac("sha256", secret()).update(`click:${recipientId}:${u}`).digest("base64url").slice(0, 32);
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const url = Buffer.from(u, "base64url").toString("utf8");
    return /^https?:\/\//i.test(url) ? { recipientId, url } : null;
  } catch {
    return null;
  }
}

export function newSubscriptionToken(): string {
  return randomBytes(24).toString("base64url");
}

export const unsubscribeUrlFor = (token: string) => `${siteUrl()}/email/unsubscribe/${encodeURIComponent(token)}`;
export const preferencesUrlFor = (token: string) => `${siteUrl()}/email/preferences/${encodeURIComponent(token)}`;
export const oneClickUrlFor = (token: string) => `${siteUrl()}/api/email/public/unsubscribe/${encodeURIComponent(token)}`;

export async function audit(actorId: string | null, action: string, targetType?: string, targetId?: string, detail?: Record<string, unknown>) {
  try {
    await prisma.emailAuditLog.create({ data: { actorId, action, targetType, targetId, detail: detail as any } });
  } catch (e) {
    console.error("[broadcast-audit]", action, e instanceof Error ? e.message : e);
  }
}

// ───────────── Upload tickets ─────────────
// A ticket binds an upload to one storage key, type, size and admin, so finalize can never be pointed at an arbitrary object.

export type UploadTicket = { key: string; mime: string; size: number; kind: "image" | "resource"; visibility: "public" | "private"; name: string; admin: string; exp: number };

export function signTicket(t: UploadTicket): string {
  const body = Buffer.from(JSON.stringify(t)).toString("base64url");
  const sig = createHmac("sha256", secret()).update(`ticket:${body}`).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyTicket(raw: string, admin: string): UploadTicket | null {
  const [body, sig] = raw.split(".");
  if (!body || !sig) return null;
  const expected = createHmac("sha256", secret()).update(`ticket:${body}`).digest("base64url");
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const t = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as UploadTicket;
    return t.exp > Date.now() && t.admin === admin ? t : null;
  } catch {
    return null;
  }
}
