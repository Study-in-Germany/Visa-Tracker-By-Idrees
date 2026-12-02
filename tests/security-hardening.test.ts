import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import path from "node:path";
import { getClientIp } from "../lib/security/client-ip";
import { isPublicHttpUrl } from "../lib/security/ssrf";
import { redact, redactString } from "../lib/logger";
import { checkEnv } from "../lib/env";
import { rateLimit } from "../lib/rate-limit";
import { getSecurityHeaders } from "../lib/security/security-headers-cjs";

const ROOT = path.resolve(__dirname, "..");
const h = (init: Record<string, string>) => ({ headers: new Headers(init) });

test("getClientIp prefers platform headers and ignores a client-forged leftmost X-Forwarded-For", () => {
  assert.equal(getClientIp(h({ "x-vercel-forwarded-for": "203.0.113.9", "x-forwarded-for": "1.1.1.1" })), "203.0.113.9");
  assert.equal(getClientIp(h({ "x-real-ip": "198.51.100.4", "x-forwarded-for": "6.6.6.6" })), "198.51.100.4");
  // attacker sends "X-Forwarded-For: 6.6.6.6"; the trusted proxy appends the real peer last
  assert.equal(getClientIp(h({ "x-forwarded-for": "6.6.6.6, 203.0.113.50" })), "203.0.113.50");
  assert.equal(getClientIp(h({})), "unknown");
  assert.equal(getClientIp(null), "unknown");
});

test("isPublicHttpUrl blocks SSRF targets", () => {
  for (const bad of [
    "http://localhost/",
    "http://127.0.0.1/",
    "http://169.254.169.254/latest/meta-data",
    "http://10.0.0.5/",
    "http://192.168.1.1/",
    "http://172.16.0.1/",
    "http://[::1]/",
    "http://0x7f000001/",
    "http://2130706433/",
    "file:///etc/passwd",
    "ftp://example.com/",
    "http://user:pw@example.com/",
    "http://svc.internal/",
    "not a url",
  ]) {
    assert.equal(isPublicHttpUrl(bad), false, bad);
  }
  for (const ok of ["https://www.tum.de/", "http://uni-example.de/path?q=1"]) {
    assert.equal(isPublicHttpUrl(ok), true, ok);
  }
});

test("logger redaction hides secrets by key and by value", () => {
  const out = redact({
    password: "hunter2",
    otp: "123456",
    nested: { authorization: "Bearer abcdefghijklmnop" },
    note: "ok",
  }) as Record<string, any>;
  assert.equal(out.password, "[redacted]");
  assert.equal(out.otp, "[redacted]");
  assert.equal(out.nested.authorization, "[redacted]");
  assert.equal(out.note, "ok");
  assert.ok(!redactString("failed postgresql://user:secret@host/db").includes("secret"));
  assert.ok(!redactString("token " + "a".repeat(64)).includes("a".repeat(64)));
});

test("checkEnv flags missing/short secrets and weak production config", () => {
  assert.ok(checkEnv({ NODE_ENV: "production" } as any).fatal.length >= 2);
  assert.ok(checkEnv({ NODE_ENV: "production", DATABASE_URL: "x", AUTH_SECRET: "short" } as any).fatal.some((m) => /32/.test(m)));
  const good = checkEnv({
    NODE_ENV: "production",
    DATABASE_URL: "x",
    AUTH_SECRET: "x".repeat(40),
    SITE_URL: "https://a.b",
    CRON_SECRET: "c".repeat(20),
    GMAIL_APP_PASSWORD: "p",
    S3_BUCKET: "b",
  } as any);
  assert.deepEqual(good.fatal, []);
  assert.deepEqual(good.warnings, []);
});

test("in-memory limiter enforces window and is per key", () => {
  const k = `t-${Math.random()}`;
  assert.equal(rateLimit(k, 2, 60_000), true);
  assert.equal(rateLimit(k, 2, 60_000), true);
  assert.equal(rateLimit(k, 2, 60_000), false);
  assert.equal(rateLimit(`${k}-other`, 2, 60_000), true);
});

test("production security headers include CSP lockdown directives, HSTS, nosniff and frame protection", () => {
  const map = Object.fromEntries(getSecurityHeaders(true).map((x: any) => [x.key, x.value]));
  assert.match(map["Content-Security-Policy"], /frame-ancestors 'none'/);
  assert.match(map["Content-Security-Policy"], /object-src 'none'/);
  assert.doesNotMatch(map["Content-Security-Policy"], /unsafe-eval/);
  assert.match(map["Strict-Transport-Security"], /max-age=\d{7,}/);
  assert.equal(map["X-Content-Type-Options"], "nosniff");
  assert.equal(map["X-Frame-Options"], "DENY");
  const dev = Object.fromEntries(getSecurityHeaders(false).map((x: any) => [x.key, x.value]));
  assert.ok(!("Strict-Transport-Security" in dev));
});

// ---- Structural deny-by-default authorization coverage -------------------------------------------------

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith("route.ts") ? [p] : [];
  });
}
const routes = walk(path.join(ROOT, "app", "api")).map((p) => ({
  rel: path.relative(ROOT, p).replace(/\\/g, "/"),
  src: readFileSync(p, "utf8"),
}));
// Email Broadcast admin routes use the run() wrapper from lib/broadcast/http, which calls requireAdmin() (asserted in tests/broadcast-security.test.ts).
const BROADCAST_ADMIN_GUARD = /from "@\/lib\/broadcast\/http"/;
const GUARD = /requireAdmin\(|guardAdmin\(|requireAdminManager\(|requireApplicant\(|getActor\(|getSession\(|getApplicantSession\(|validCronAuth\(|CRON_SECRET/;

/** Routes that are intentionally reachable without a session. Anything new must be added here deliberately. */
const PUBLIC_OR_PREAUTH = new Set([
  "app/api/health/route.ts",
  "app/api/health/ready/route.ts",
  "app/api/admin/login/route.ts",
  "app/api/admin/logout/route.ts",
  // Administrator self-service recovery: reachable without a session by design (single-use emailed tokens, rate limited, generic responses).
  "app/api/admin/password/forgot/route.ts",
  "app/api/admin/password/reset/route.ts",
  "app/api/admin/verify-email/route.ts",
  "app/api/applicant/login/route.ts",
  "app/api/applicant/logout/route.ts",
  "app/api/applicant/otp/request/route.ts",
  "app/api/applicant/otp/select/route.ts",
  "app/api/applicant/otp/verify/route.ts",
  "app/api/applicant/recovery/reset/route.ts",
  "app/api/analytics/dashboard/route.ts",
  "app/api/analytics/route.ts",
  "app/api/applicants/facets/route.ts",
  "app/api/forecast/route.ts",
  "app/api/intelligence/route.ts",
  "app/api/stats/route.ts",
  "app/api/session/route.ts",
  "app/api/unsubscribe/route.ts",
  // Public German teacher reviews: no account by design. Same-origin checked, size capped, validated, honeypot + minimum fill time, rate limited per IP/teacher, DB-level dedupe.
  "app/api/german/reviews/route.ts",
  // Public contact form: no account by design. Same-origin checked, size capped, validated (single-line fields cannot carry header injection), honeypot + minimum fill time, rate limited per IP and address, DB-level dedupe. Visitors can never read messages back.
  "app/api/contact/route.ts",
  // Administrator password recovery / email verification: authenticated by single-use, expiring grant tokens, rate limited.
  "app/api/admin/password/forgot/route.ts",
  "app/api/admin/password/reset/route.ts",
  "app/api/admin/verify-email/route.ts",
  // Email broadcast public endpoints: authenticated by unguessable per-recipient tokens (or an HMAC), rate limited, no cookies involved.
  "app/api/email/public/unsubscribe/[token]/route.ts",
  "app/api/email/public/preferences/[token]/route.ts",
  "app/api/email/public/click/[token]/route.ts",
]);

test("every API route either enforces a server-side guard or is explicitly allow-listed as public/pre-auth", () => {
  const unguarded = routes.filter((r) => !GUARD.test(r.src) && !BROADCAST_ADMIN_GUARD.test(r.src) && !PUBLIC_OR_PREAUTH.has(r.rel)).map((r) => r.rel);
  assert.deepEqual(unguarded, []);
});

test("every /api/admin/** route (except login bootstrap) requires an admin role server-side", () => {
  const bootstrap = /api\/admin\/(login|logout|verify-email|password\/(forgot|reset))(\/|$)/;
  for (const r of routes.filter((x) => x.rel.startsWith("app/api/admin/") && !bootstrap.test(x.rel))) {
    assert.ok(/requireAdmin\(|requireAdminManager\(|guardAdmin\(|role !== "admin"/.test(r.src) || BROADCAST_ADMIN_GUARD.test(r.src), `${r.rel} lacks an admin check`);
  }
});

test("every /api/applicant/me/** route derives identity from the verified session via requireApplicant", () => {
  const own = routes.filter((x) => x.rel.startsWith("app/api/applicant/me/") || x.rel === "app/api/applicant/sessions/route.ts");
  assert.ok(own.length >= 5);
  for (const r of own) {
    assert.ok(/requireApplicant\(/.test(r.src), `${r.rel} must call requireApplicant()`);
    assert.ok(
      !/searchParams\.get\(["']applicantId["']\)|body\.applicantId|params\.id/.test(r.src),
      `${r.rel} must not trust a client-supplied applicant id`
    );
  }
});

test("error boundaries and health endpoints exist and never render raw error messages", () => {
  for (const f of ["app/error.tsx", "app/global-error.tsx", "app/not-found.tsx", "app/api/health/route.ts", "app/api/health/ready/route.ts"]) {
    assert.ok(existsSync(path.join(ROOT, f)), `${f} missing`);
  }
  for (const f of ["app/error.tsx", "app/global-error.tsx"]) {
    assert.ok(!/\{error\.message\}|error\.stack/.test(readFileSync(path.join(ROOT, f), "utf8")), `${f} must not render error.message/stack`);
  }
});

test("rate-limited auth/OTP endpoints return Retry-After and the service worker never caches API or private routes", () => {
  for (const f of [
    "app/api/admin/login/route.ts",
    "app/api/applicant/login/route.ts",
    "app/api/applicant/otp/request/route.ts",
    "app/api/applicant/otp/verify/route.ts",
  ]) {
    assert.match(readFileSync(path.join(ROOT, f), "utf8"), /Retry-After/, f);
  }
  const sw = readFileSync(path.join(ROOT, "public/sw.js"), "utf8");
  for (const needle of ['"/api/"', '"/admin"', '"/dashboard"']) assert.ok(sw.includes(needle), `sw.js must exclude ${needle}`);
});

test("no unsafe raw SQL helpers are used anywhere in application code", () => {
  const offenders: string[] = [];
  const scan = (dir: string) =>
    readdirSync(dir).forEach((n) => {
      const p = path.join(dir, n);
      if (statSync(p).isDirectory()) return scan(p);
      if (!/\.(ts|tsx)$/.test(n)) return;
      if (/\$(queryRawUnsafe|executeRawUnsafe)/.test(readFileSync(p, "utf8"))) offenders.push(path.relative(ROOT, p));
    });
  for (const d of ["app", "lib", "components", "hooks"]) scan(path.join(ROOT, d));
  assert.deepEqual(offenders, []);
});
