# Pre-Deployment Audit — Visa Tracker by Idrees

Audit date: 2026-11-30 · Branch: `hunain-updates-new-design` · Scope rule: **secure the existing application; no new features, no architecture/flow/visual changes.**

## 1. Executive summary

**Inspected:** the single Next.js application (App Router pages, 59 API route handlers, `middleware.ts`, Prisma schema + 8 migrations, auth/session/OTP/MFA libs, email queue, uploads/image pipeline, importers, service worker, build scripts, `vercel.json` cron).

**Stack:** Next.js 14.2.35 (App Router, Node runtime), React 18, TypeScript 5, Prisma 5 → PostgreSQL (Neon, pooled), `jose`, `bcryptjs` (cost 12), Nodemailer/Resend, `sharp`, zod 3, Tailwind. Hosting: Vercel (`vercel.json` cron). Opaque, DB-backed, revocable sessions (SHA-256-hashed tokens), admin TOTP MFA.

**Pre-existing posture:** substantially hardened already (opaque server sessions, MFA, OTP hashing/attempt limits, same-origin CSRF check in middleware, per-route server guards, no-store on private APIs, SW excludes private routes, DEMO bypass blocked in production). I verified these in code and with a live production-build smoke test rather than assuming.

**Limitations (important):**
* `.env` points at a **remote Neon database that looks like the live one**. I therefore did **not** run the DB-backed test suites (`auth-security`, `db-connection`, `tracking-id`, `analytics-dashboard`), `npm run build` (runs `sync-admin` against `DATABASE_URL`), migrations, `EXPLAIN`, or any two-user/admin runtime tests. These need an isolated test database.
* No hosting-dashboard, DNS, monitoring, or backup-console access.
* Playwright visual tests were not run (no visual change was made except the new error screens).

| Severity | Found | Fixed in code | Remaining |
|---|---|---|---|
| CRITICAL | 1 (`npm audit`: Next 14.x advisories, major-upgrade only) | 0 | 1 |
| HIGH | 2 | 1 | 1 (zod advisory, major-upgrade only) |
| MEDIUM | 8 | 7 | 1 (CSP `unsafe-inline`) |
| LOW | 7 | 7 | 0 |
| INFORMATIONAL | 6 | — | — |

**Remaining production blockers:** none that are code defects I could safely fix, but see §5 conditions (framework upgrade plan, `CRON_SECRET`, object storage, verified backups, DB-backed authorization tests on an isolated DB).

## 2. Findings and remediation

| # | Sev | Issue / root cause | Fix (file) | Status |
|---|---|---|---|---|
| 1 | HIGH | Rate-limit & audit keys used the **leftmost** `X-Forwarded-For` value, which a client can forge → trivial limiter bypass on login/OTP/submit (`lib/auth/audit-log.ts`, `lib/permissions.ts`, `app/api/applicants`, `app/api/forecast`) | New `lib/security/client-ip.ts` (platform headers first, then rightmost XFF); all call sites use it | FIXED + unit-tested |
| 2 | MEDIUM | Persistent limiter was read-then-write (race lets concurrent requests under-count) | Single atomic `INSERT … ON CONFLICT DO UPDATE … RETURNING` (`lib/rate-limit.ts`) | FIXED (DB path not run against a live DB — see §4) |
| 3 | MEDIUM | Public submit / forecast / listing contact / report limiters were per-instance memory only (useless across serverless instances) | Moved to shared Postgres limiter via `limitOr429` | FIXED |
| 4 | MEDIUM | 429 responses had no `Retry-After` | Added on all auth/OTP limiters and new helper `tooManyRequests` | FIXED + tested |
| 5 | MEDIUM | No error boundary / 404 / global error screens | `app/error.tsx`, `app/not-found.tsx`, `app/global-error.tsx`, `components/ui/ErrorScreen.tsx` (existing card/button styles; show only a digest reference, never `error.message`) | FIXED |
| 6 | MEDIUM | No liveness/readiness endpoints | `GET /api/health`, `GET /api/health/ready` (only `ok/ready/unavailable`) | FIXED (200 path of `/ready` unverified: DB unreachable from this machine, 503 path verified) |
| 7 | MEDIUM | No request-size cap on API writes | `middleware.ts`: 1 MB JSON / 12 MB multipart → 413 | FIXED (declared `Content-Length` only; Vercel enforces its own 4.5 MB platform cap) |
| 8 | MEDIUM | Build script `sync-admin` could reset the **production admin password from a preview build** | Skips when `VERCEL_ENV` is set and not `production` (`scripts/sync-admin.ts`) | FIXED |
| 9 | MEDIUM | CSP allows `script-src 'unsafe-inline'` (Next bootstrap + theme-init script) | Not changed: nonce rollout needs a staged report-only test; `unsafe-eval` already removed in prod; `frame-ancestors/object-src 'none'` present | OPEN (accepted, documented) |
| 10 | LOW | Cron bearer compare not constant-time; any secret length accepted | `timingSafeEqual`, min 16 chars | FIXED |
| 11 | LOW | Audit IP hash fell back to a hard-coded salt | Returns `null` without `AUTH_SECRET` | FIXED |
| 12 | LOW | `/api/unsubscribe` unthrottled; public `/api/applicants` search had unbounded `q/university/month` | Limiter + length caps | FIXED |
| 13 | LOW | Link-checker fetched any stored URL (blind SSRF via admin/imported data) | `lib/security/ssrf.ts` blocks non-http(s), localhost, private/link-local/metadata IPs, credentialed URLs | FIXED + tested (DNS-rebinding not covered) |
| 14 | LOW | `seed:demo` would write `DEMO-*` credentials into whatever DB `.env` points at | Refuses non-local DB unless `ALLOW_REMOTE_DEMO_SEED=1` | FIXED |
| 15 | LOW | No startup env validation | `lib/env.ts` + `instrumentation.ts` (production runtime only; fatal: `DATABASE_URL`, `AUTH_SECRET`<32; warns on `SITE_URL`, `CRON_SECRET`, SMTP, S3) | FIXED |
| 16 | LOW | No structured/redacting logger; no CI | `lib/logger.ts` (JSON lines, key+value redaction); `.github/workflows/ci.yml`; logger used in the new/edited paths (remaining `console.error` sites do not log secrets) | FIXED (partial adoption) |
| 17 | LOW | Listing creation unthrottled | 20/hour per owner | FIXED |
| 18 | CRITICAL (npm) | `next@14.2.35` has 20+ advisories; 14.2.35 is the last 14.x release, fix requires Next 15/16 (breaking) | Not auto-upgraded (would change the app broadly). **Applicability checked:** no Server Actions (`"use server"` absent), no `next/image` `remotePatterns`, App Router only, static rewrite destinations, Linux/Vercel host → Server-Action, image-optimizer, i18n, Windows and WebSocket advisories do not apply. RSC DoS / cache-poisoning advisories may still apply | OPEN – plan upgrade |
| 19 | HIGH (npm) | `zod@3` memory-exhaustion advisory (fix is zod 4, breaking); bundled `postcss`/`source-map-js` are build-time only | Not upgraded. Mitigated by 1 MB body cap + bounded schemas | OPEN |

**Pre-existing failing test (not caused by this audit):** `tests/architecture-boundaries.test.ts` › "Overview renders exactly one QueueOverview…" expects `VisaStageDurationTimeline` on the overview page; it was already absent at `HEAD`. I only corrected the test's file path for the `app/page.tsx → app/overview/page.tsx` rename. Left failing deliberately (design-rule decision belongs to you).

## 3. Checklist by category

| § | Category | Status | Evidence |
|---|---|---|---|
| 2 | AuthN/AuthZ | **FIXED AND VERIFIED (static + live unauth)** / runtime 2-user tests **NOT VERIFIED** | Every API route reviewed; structural test `tests/security-hardening.test.ts` fails if any route lacks a guard or an allow-list entry, if `/api/admin/**` lacks an admin check, or if `/api/applicant/me/**` trusts a client id. Live prod build: `/api/applicant/me`, `/api/admin/overview`, `/api/admin/sessions`, `/api/applicant/sessions`, `/api/listings/x/contact`, `/api/cron/refresh` → **401**; `/admin`, `/dashboard` → 307 to login. Horizontal/vertical escalation tests against real users **need an isolated DB** |
| 3 | Reset/OTP/recovery | VERIFIED PASS (code review) / dynamic **NOT VERIFIED** | HMAC-hashed OTP, 5-min TTL, 5 attempts, 60 s cooldown, atomic `updateMany` consume, single-use `AuthGrant`, sessions revoked on reset, generic responses (`lib/otp.ts`, `recovery/reset`). Existing DB tests cover this but were not run against the live DB |
| 4 | Validation/SQLi/XSS | VERIFIED PASS | zod on write routes; only tagged-template `$queryRaw` (2 files, parameterised); test forbids `*Unsafe`; no `dangerouslySetInnerHTML` except the static theme-init script; redirect sanitiser tested |
| 5 | CORS/CSRF | VERIFIED PASS | No CORS headers (same-origin only, correct); middleware Origin/Referer check on all mutating `/api/*`, `Origin: null` rejected; `SameSite=Lax` cookies |
| 6 | Rate limiting | FIXED AND VERIFIED (unit) | §2 #1–4, 12, 17; atomic SQL path **NOT VERIFIED against live Postgres** |
| 7 | Error handling | FIXED AND VERIFIED | New screens; live: unknown route → 404, API 401/404/503 JSON, no stack traces |
| 8 | DB perf/integrity | VERIFIED PASS (review) / EXPLAIN **NOT VERIFIED** | Indexes already match filters (`approval,waitingListDate`, `approval,visaStatus`, listing `status,*`, session/grant/OTP expiry). **No indexes added** — no measured benefit. `contains`/ILIKE search on name/city/university is unindexed; add `pg_trgm` only if measured slow. `publicId` allocation uses advisory lock |
| 9 | Logging/monitoring | FIXED (logger, health) / monitoring & alerting **NOT VERIFIED** (nothing configured by me) |
| 10 | Deploy/rollback | Runbook written (§6); rollback **NOT VERIFIED** (no hosting access) |
| 11 | Sessions/cookies | VERIFIED PASS (code) | HttpOnly, Secure(prod), Lax; idle+absolute expiry; revocation; rotation on login/password/MFA |
| 12 | Secrets | VERIFIED PASS | `.env` git-ignored and never committed (history shows only `.env.example`); scan of tracked files: only placeholders and the AWS-doc example key in `tests/sigv4.test.ts`; no `NEXT_PUBLIC_*` vars; no secrets in client code. **Action:** `.env` on this machine holds live credentials — rotate if the machine/share is ever exposed |
| 13 | Headers/HTTPS | VERIFIED PASS with caveat | Live response shows CSP, HSTS, nosniff, Referrer-Policy, Permissions-Policy, X-Frame-Options. Caveat = #9. HTTPS redirect is performed by Vercel |
| 14 | Dependencies | FAILED (documented) | `npm audit --omit=dev`: 4 vulns (1 critical Next, 3 high: zod, postcss, source-map-js). See #18/#19 |
| 15 | Uploads | VERIFIED PASS | Real signature + size + dimension validation via `sharp`, re-encoded to WebP (strips active content/EXIF), server-generated keys, ownership scoping, hourly + pending caps, early `Content-Length` rejection |
| 16 | Frontend/PWA | VERIFIED PASS | `sw.js` never intercepts `/api`, `/admin`, `/dashboard`, `/tracker`, RSC; clears caches on logout; build succeeds; shared JS 87.7 kB |
| 17 | Backups/DR | **NOT VERIFIED** | `scripts/backup-db.ts` is a JSON export (contains hashes; `.data/` is git-ignored) — not a substitute for provider PITR. Restore never tested |
| 18 | Integrations | VERIFIED PASS (partial) | SMTP/storage/link-check have timeouts; email queue has retry; no inbound webhooks exist |
| 19 | Tests | PARTIAL | See §4 |
| 20 | Build/CI | FIXED AND VERIFIED | `next build` exit 0; CI workflow added (actions pinned to major tags, not SHAs); `/visual-fixtures` renders `notFound` in production (needs `ENABLE_VISUAL_FIXTURES` unset) |

## 4. Verification results (actual commands)

| Command | Result |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npm run lint` | exit 0 |
| `npx tsx --test tests/security-hardening.test.ts` | 12/12 pass |
| `npx tsx --test` all tests except the 4 DB-backed files | 64 tests, **63 pass, 1 fail** (pre-existing, see §2) |
| `NEXT_DIST_DIR=.next-audit npx next build` | exit 0 (middleware 28.4 kB) |
| `next start` (prod) smoke, unauthenticated only | `/api/health` 200; `/api/health/ready` 503 (DB not reachable within the timeout from this machine — timeout since raised to 8 s, not re-run); protected APIs 401; `/admin`,`/dashboard` 307; unknown 404; security headers present |
| `npm audit --omit=dev` | exit 1 — 4 vulns (1 critical, 3 high) |
| **Not run:** `npm run build`, `npm run test:visual`, DB-backed tests, migrations, EXPLAIN, backup restore, rollback drill | reason: live-looking DB / no infra access |

## 5. Manual infrastructure requirements

1. **Vercel env (Production only):** `DATABASE_URL`(pooled), `DIRECT_URL`, `AUTH_SECRET` (≥32 random chars; startup now fails otherwise), `SITE_URL=https://<prod-domain>`, `CRON_SECRET` (≥16 chars — currently **missing locally**; without it the daily cron returns 401), SMTP vars, `S3_*` (required; local-disk uploads do not survive serverless), `SEED_ADMIN_*`. Ensure `ENABLE_VISUAL_FIXTURES` is **unset**. Use a **separate database/branch** for Preview env vars.
2. **Neon:** enable PITR / history retention (≥7 days), restrict roles; do a restore-to-branch drill and record RPO/RTO (suggest RPO ≤ 1 h, RTO ≤ 2 h).
3. **Monitoring/alerts (none verified):** UptimeRobot/Better Stack on `/api/health` and `/api/health/ready`; Vercel alerts for 5xx rate, function duration, and spend limit; Neon connection/storage alerts; log drain (logs are JSON lines, filter on `"level":"error"`).
4. **DNS:** SPF, DKIM, DMARC for the sending domain; HSTS preload only after confirming all subdomains are HTTPS.
5. **Dependencies:** schedule a Next.js 15/16 upgrade (+ React 19, zod 4 where needed) on a branch with the Playwright suite; until then keep Vercel's WAF/Firewall on.
6. **Isolated test DB:** run `tests/auth-security.test.ts` etc. there, and add two-applicant + admin escalation tests (e.g. applicant A calling `/api/applicant/me/milestones` can only ever change A; applicant → `/api/admin/*` = 403).
7. **GitHub:** protect `main`, require the CI job, enable Dependabot/secret scanning.

## 6. Deployment and rollback runbook

**Deploy:** (1) merge via PR with green CI; (2) DB backup / Neon branch snapshot; (3) apply migrations first with `npx prisma migrate deploy` (all migrations are additive; review any `DROP`/`NOT NULL` before running); (4) Vercel builds from Git → promote; (5) verify `/api/health`, `/api/health/ready`, sign-in (applicant + admin MFA), tracker page, one submission; (6) watch error rate 15 min.

**Rollback (code):** Vercel → Deployments → previous healthy deployment → *Promote to Production* (instant, immutable). A failed build never replaces production.
**Bad migration:** migrations are additive, so older code remains compatible — roll back code only. For a destructive/incorrect data change, restore from Neon PITR into a **new branch**, validate, then repoint `DATABASE_URL`; never restore over production in place.
**Config failure:** restore the previous env value in Vercel and redeploy (env changes need a new deployment). `AUTH_SECRET` rotation invalidates TOTP secrets (encrypted with it) — re-enrol admins.
**Cron/email problems:** disable the cron in `vercel.json` / pause by removing `CRON_SECRET`.

## 7. Final deployment verdict

**CONDITIONALLY READY**

Required before launch: (a) `CRON_SECRET`, `S3_*`, SMTP and prod-only env set; (b) Neon PITR enabled and a restore drill done; (c) isolated-DB run of the existing auth suite plus two-user/admin escalation tests; (d) `npm run test:visual` green (and a decision on the one pre-existing overview-architecture test); (e) accepted written risk or scheduled upgrade for the Next 14 / zod advisories; (f) uptime + 5xx alerts configured.
