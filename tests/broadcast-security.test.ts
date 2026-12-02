import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

process.env.AUTH_SECRET = "test-secret-key-for-unit-tests-only-1234";
process.env.SITE_URL = "https://site.test";
process.env.S3_BUCKET = "pub";
process.env.S3_PRIVATE_BUCKET = "priv";
process.env.S3_ACCESS_KEY_ID = "AKIAEXAMPLE";
process.env.S3_SECRET_ACCESS_KEY = "secret";
process.env.S3_PUBLIC_URL = "https://cdn.test";
process.env.S3_ENDPOINT = "https://acct.r2.cloudflarestorage.com";

// Tiny in-memory Prisma stand-in for the unsubscribe flow.
type Row = Record<string, any>;
const subs: Row[] = [], supp: Row[] = [], recips: Row[] = [], events: Row[] = [];
const find = (rows: Row[], where: Row) => rows.find((r) => Object.entries(where).every(([k, v]) => r[k] === v)) ?? null;
(globalThis as any).prisma = {
  emailSubscription: { findUnique: async ({ where }: Row) => find(subs, where), update: async ({ where, data }: Row) => Object.assign(find(subs, where)!, data) },
  emailSuppression: { upsert: async ({ where, create }: Row) => { if (!find(supp, where)) supp.push(create); } },
  emailCampaignRecipient: {
    findFirst: async () => null,
    updateMany: async ({ where, data }: Row) => { const hit = recips.filter((r) => r.email === where.email && where.status.in.includes(r.status)); hit.forEach((r) => Object.assign(r, data)); return { count: hit.length }; },
  },
  emailDeliveryEvent: { create: async ({ data }: Row) => events.push(data) },
  applicant: {}, externalTimelineObservation: {}, queueObservation: {}, evidenceSource: {}, forecastSnapshot: {}, authSession: {}, authGrant: {}, $disconnect: async () => undefined,
};
(globalThis as any).prismaVersion = 4;

test("click tokens carry an HMAC so destinations can not be tampered with (no open redirect)", async () => {
  const { signClick, verifyClick } = await import("../lib/broadcast/config");
  const t = signClick("rec1", "https://example.com/page");
  assert.deepEqual(verifyClick(t), { recipientId: "rec1", url: "https://example.com/page" });
  const [r, , s] = t.split(".");
  const forged = `${r}.${Buffer.from("https://evil.test").toString("base64url")}.${s}`;
  assert.equal(verifyClick(forged), null);
  assert.equal(verifyClick("garbage"), null);
  assert.equal(verifyClick(signClick("rec1", "javascript:alert(1)")), null);
});

test("upload tickets bind a key to one admin and expire", async () => {
  const { signTicket, verifyTicket } = await import("../lib/broadcast/config");
  const base = { key: "broadcast/images/2026-01/x-a.png", mime: "image/png", size: 10, kind: "image" as const, visibility: "public" as const, name: "a.png", admin: "admin1" };
  const ok = signTicket({ ...base, exp: Date.now() + 60_000 });
  assert.ok(verifyTicket(ok, "admin1"));
  assert.equal(verifyTicket(ok, "admin2"), null, "another admin can not use it");
  assert.equal(verifyTicket(signTicket({ ...base, exp: Date.now() - 1 }), "admin1"), null);
  const [body, sig] = ok.split(".");
  const tampered = Buffer.from(JSON.stringify({ ...base, key: "../../etc/passwd", exp: Date.now() + 60_000 })).toString("base64url");
  assert.equal(verifyTicket(`${tampered}.${sig}`, "admin1"), null);
  assert.ok(body);
});

test("presigned download URLs are signed, expiring and force the original filename and type", async () => {
  const { createDownloadUrl, createUploadTarget } = await import("../lib/broadcast/objects");
  const url = new URL(createDownloadUrl("broadcast/resources/2026-01/abc-cv.pdf", "private", "My CV.pdf", "application/pdf", 300));
  assert.equal(url.host, "acct.r2.cloudflarestorage.com");
  assert.match(url.pathname, /^\/priv\/broadcast\/resources\//, "restricted files come from the private bucket");
  assert.equal(url.searchParams.get("X-Amz-Expires"), "300");
  assert.ok(url.searchParams.get("X-Amz-Signature"));
  assert.match(url.searchParams.get("response-content-disposition")!, /^attachment; filename="My CV\.pdf"/);
  assert.equal(url.searchParams.get("response-content-type"), "application/pdf");
  const evil = new URL(createDownloadUrl("k.pdf", "public", 'a"\r\nSet-Cookie: x=1.pdf', "application/pdf"));
  assert.doesNotMatch(decodeURIComponent(evil.searchParams.get("response-content-disposition")!.split("filename*")[0]), /[\r\n]/);
  const up = createUploadTarget("broadcast/images/2026-01/a.png", "image/png", "public", "/local");
  assert.equal(up.local, false);
  assert.match(up.url, /X-Amz-Signature=/);
  assert.match(up.url, /pub\/broadcast\/images/);
});

test("uploaded bytes must match the declared type; scripts renamed to images are rejected", async () => {
  const { contentMatchesType, safeFileName } = await import("../lib/broadcast/objects");
  assert.ok(contentMatchesType("image/png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])));
  assert.equal(contentMatchesType("image/png", Buffer.from("<script>alert(1)</script>")), false);
  assert.ok(contentMatchesType("application/pdf", Buffer.from("%PDF-1.7 ...")));
  assert.equal(contentMatchesType("application/pdf", Buffer.from("MZ executable")), false);
  assert.equal(contentMatchesType("text/plain", Buffer.from([65, 0, 66])), false);
  assert.equal(contentMatchesType("application/x-msdownload", Buffer.from("MZ")), false);
  assert.equal(safeFileName("../../etc/passwd"), "passwd");
  assert.equal(safeFileName('a"<b>.pdf'), "ab.pdf");
});

test("provider errors are classified so ambiguous failures are never blindly retried", async () => {
  const { classifyFailure } = await import("../lib/broadcast/transport");
  assert.equal(classifyFailure({ code: "EAUTH", responseCode: 535 }).kind, "auth");
  assert.equal(classifyFailure({ responseCode: 550, response: "550 5.1.1 mailbox unavailable" }).kind, "hard_bounce");
  assert.equal(classifyFailure({ responseCode: 554, response: "554 message rejected as spam" }).kind, "permanent");
  assert.equal(classifyFailure({ responseCode: 421, response: "421 slow down" }).kind, "retry");
  assert.equal(classifyFailure({ code: "ECONNECTION" }).kind, "retry");
  assert.equal(classifyFailure({ code: "ETIMEDOUT", command: "DATA" }).kind, "uncertain");
  assert.equal(classifyFailure({ code: "ECONNRESET" }).kind, "uncertain");
});

test("unsubscribing suppresses the address, cancels pending sends and is idempotent; unknown tokens fail", async () => {
  subs.push({ id: "s1", email: "a@x.co", token: "tok-a", status: "SUBSCRIBED" });
  recips.push({ id: "r1", email: "a@x.co", status: "PENDING" }, { id: "r2", email: "a@x.co", status: "ACCEPTED" });
  const { applyUnsubscribe } = await import("../lib/broadcast/subscription");
  assert.equal(await applyUnsubscribe("tok-a"), true);
  assert.equal(subs[0].status, "UNSUBSCRIBED");
  assert.equal(supp.length, 1);
  assert.equal(supp[0].reason, "UNSUBSCRIBE");
  assert.equal(recips[0].status, "SKIPPED");
  assert.equal(recips[1].status, "ACCEPTED", "already accepted mail is untouched");
  assert.equal(await applyUnsubscribe("tok-a"), true);
  assert.equal(supp.length, 1);
  assert.equal(await applyUnsubscribe("nope"), false);
  assert.equal(await applyUnsubscribe(""), false);
});

// ───────── static guards over the route files ─────────

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => { const p = path.join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
}
const root = path.join(__dirname, "..");

test("every admin broadcast API route is wrapped by the server-side admin guard", () => {
  const files = walk(path.join(root, "app/api/admin/email")).filter((f) => f.endsWith("route.ts"));
  assert.ok(files.length >= 20);
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    const handlers = [...src.matchAll(/export async function (GET|POST|PUT|PATCH|DELETE)\b[^{]*\{([\s\S]*?)\n\}/g)];
    assert.ok(handlers.length > 0, f);
    for (const h of handlers) assert.match(h[2], /return run\(/, `${path.relative(root, f)} ${h[1]} must use run() (requireAdmin)`);
  }
  const http = readFileSync(path.join(root, "lib/broadcast/http.ts"), "utf8");
  assert.match(http, /requireAdmin\(\)/);
});

test("the cron worker endpoint requires the CRON_SECRET bearer token", () => {
  const src = readFileSync(path.join(root, "app/api/cron/broadcast/route.ts"), "utf8");
  assert.match(src, /timingSafeEqual/);
  assert.match(src, /Unauthorized/);
});

test("public unsubscribe GET never changes state; only POST does", () => {
  const src = readFileSync(path.join(root, "app/api/email/public/unsubscribe/[token]/route.ts"), "utf8");
  const get = src.slice(src.indexOf("export async function GET"));
  assert.doesNotMatch(get, /applyUnsubscribe|update\(|upsert\(/);
  assert.match(src, /export async function POST/);
});

test("campaign content is locked once a campaign leaves Draft and double-submits are compare-and-set", () => {
  const src = readFileSync(path.join(root, "lib/broadcast/service.ts"), "utf8");
  assert.match(src, /where: \{ id, status: "DRAFT" \}, data: \{ status: "QUEUED" \}/);
  assert.match(src, /content is locked/);
  assert.match(src, /where: \{ id, status: "DRAFT" \}, data: data as any/);
});

test("recipient rows are unique per campaign and address (database constraint)", () => {
  const schema = readFileSync(path.join(root, "prisma/schema.prisma"), "utf8");
  assert.match(schema, /@@unique\(\[campaignId, email\]\)/);
  const migration = readFileSync(path.join(root, "prisma/migrations/8_email_broadcasts/migration.sql"), "utf8");
  assert.match(migration, /EmailCampaignRecipient_campaignId_email_key/);
  assert.doesNotMatch(migration, /DROP (TABLE|COLUMN)|TRUNCATE|DELETE FROM/i, "migration is purely additive");
});

test("OTP and account emails still use the separate transactional transport", () => {
  const broadcast = readFileSync(path.join(root, "lib/broadcast/transport.ts"), "utf8");
  const account = readFileSync(path.join(root, "lib/email/transporter.ts"), "utf8");
  assert.doesNotMatch(broadcast, /from ["'][^"']*email\/transporter["']/);
  assert.match(account, /sendMailWithRetry/);
  assert.doesNotMatch(readFileSync(path.join(root, "lib/email/queue.ts"), "utf8"), /broadcast/);
});
