# One email = one entry: audit, fix and production runbook

Scope: data integrity, authentication, concurrency. **No visual change** was made (the only front-end edits are an
existing `Notice` gaining a link, and the login field pre-filling from `?email=`).

## 1. Root cause of the duplicate entries (confirmed)

| # | Cause | Where | Evidence |
|---|-------|-------|----------|
| 1 | `Applicant.email` had **no unique constraint**, only a plain index. | `prisma/schema.prisma` | Production audit found 67 duplicate groups / 147 entries. |
| 2 | The public form's duplicate check only fired when **email + name + embassy + waiting-list date** all matched. Any difference (typo, a later date, a different university) created a second entry. | `app/api/applicants/route.ts` (old) | Reproduced in review; the pair `PK-ISB-10392` / `10393` differ in name and waiting-list date. |
| 3 | **Admin "add applicant" and CSV import had no duplicate check at all**, and the import stored the raw email (no trim, no case fold, no validation). | `app/api/admin/applicants`, `app/api/admin/import-applicants` | Code review. |
| 4 | Idempotency and double-tap protection lived in **per-instance in-memory Maps**, so they did nothing across serverless instances/restarts. | `app/api/applicants/route.ts` (old) | Code review. |
| 5 | Check-then-insert pattern (race window) with no DB backstop. | same | Code review; now covered by parallel tests. |
| 6 | Email-change flow could attach an address already owned by another entry. | `app/api/applicant/me/email/verify` | Code review. |

Frontend double-submit was **not** the cause: the form already had a ref guard and an Idempotency-Key. The key was
simply unenforceable server-side (#4).

## 2. What changed

**Database (additive only, migration `11_email_identity_uniqueness`)**
- `Applicant.emailKey` (nullable, **UNIQUE**) = `trim+lowercase(email)`. NULLs are allowed repeatedly, so entries without
  an email and legacy duplicate groups are unaffected until reconciled.
- `Applicant.submissionKey` (nullable, UNIQUE) = client Idempotency-Key, enforced by the database.
- `EmailReconciliation` table: audit + undo log. Nothing is deleted anywhere.
- Backfill sets `emailKey` only for emails held by exactly one entry, so the unique index can never fail on existing data.
- Idempotent (`IF NOT EXISTS`); no existing column value is modified (verified by test).

**Single chokepoint:** `lib/create-applicant.ts` is the only way entries are created (public, admin, import). It
normalises the email, allocates the Tracking ID under the existing advisory lock, blocks on legacy un-keyed
duplicates, and maps unique violations to `EmailAlreadyRegisteredError` / `SubmissionReplayError`.

**Public submit** (`POST /api/applicants`): in-memory caches removed; the retry of a successful submission returns the same
entry (200, no secrets, no access code); an email that is taken returns `409 EMAIL_ALREADY_REGISTERED` that discloses
nothing about the existing entry; an existing entry is never overwritten.

**Auth:** OTP/login lookups use `emailKey` with a legacy fallback (`lib/identity/lookup.ts`). OTP attempt budget is now
claimed atomically *before* comparing, so parallel guesses cannot exceed 5. Email change refuses an address owned by
another entry (check + unique index).

**Admin/import:** duplicate emails are rejected (admin sees which Tracking ID owns it); CSV rows get email validation
and a per-row `Email already registered` skip reason.

**Leak prevented:** several routes return "the row minus a few fields". They now also strip `emailKey`/`submissionKey`
(otherwise the lowercased email would have leaked from the public applicant view).

## 3. Existing duplicates (read-only audit of the live database, 2026-12-01)

`npm run reconcile:emails` (dry run, SELECT only): **67 groups, 147 entries.**
- **48 groups auto-resolvable**: same person, same embassy, no contradicting dates. The earliest entry (original
  Tracking ID) is kept, empty fields are filled from the duplicate, the duplicate is archived (not deleted).
- **19 groups flagged, untouched**: names, embassy or milestone dates contradict (siblings sharing a mailbox, or a
  genuine correction). **The pair from the report (`PK-ISB-10392` / `10393`) is in this set**: they differ in name and
  waiting-list date, so a human must decide. Until then the student can still sign in: after the OTP they pick their own entry
  (this is the existing secure recovery path; nobody is assigned randomly).
- No group had ownership evidence (sign-ins, verified email, listings) that discriminates between entries, so the
  48 resolutions all rest on "keep the original". **Review the dry-run report before applying.**

Archive = `approval REJECTED` + `disabledAt` + sessions revoked, with the previous values stored in `EmailReconciliation`.
Archived entries drop out of public counts/analytics automatically (they filter on `APPROVED`), which also fixes
inflated applicant counts.

## 4. Deployment sequence (nothing destructive; do not skip step 1)

1. **Backup:** create a Neon branch / PITR restore point.
2. **Migration:** apply `prisma/migrations/11_email_identity_uniqueness/migration.sql`. NOTE: the migration history of the
   Neon database has diverged from the repo (`5_connect_messaging` exists remotely only; 8, 9 and 10 are not applied),
   so `prisma migrate deploy` is unreliable there. Because migration 11 is idempotent and self-contained, run it as-is with
   `npx prisma db execute --file prisma/migrations/11_email_identity_uniqueness/migration.sql` or paste it in the Neon SQL
   editor. Do **not** run migration 10 (drops MFA columns) as part of this change unless you intend to.
3. **Deploy** the application. (Deploying before step 2 breaks every applicant query, since Prisma selects all columns.)
   The previous release keeps working after step 2: the new columns are nullable and unused by it.
4. `npm run reconcile:emails -- --out report.json` (dry run) and review.
5. `npm run reconcile:emails -- --apply --i-have-a-backup`. It prints a batch id.
6. For each flagged group an administrator decides: `npm run reconcile:emails -- --resolve PK-ISB-10392,PK-ISB-10393 --i-have-a-backup`.
7. Verify: one submission, one OTP sign-in, `/tracker` counts.

Between steps 2 and 5, entries created by the *old* release have a NULL `emailKey`; the apply step back-fills them.

## 5. Rollback

- Undo reconciliation: `npm run reconcile:emails -- --rollback <batchId>` (restores approval/disabled state, removes merged values).
- Undo schema (only if ever needed; SQL is at the bottom of the migration file). Restoring the Step 1 snapshot is the ultimate fallback.
- Code rollback to the previous release is safe at any point after step 2.

## 6. Verification actually executed

Everything below ran against a **throwaway local PostgreSQL** (`localhost:54329`); the Neon database was only ever read.

| Check | Result |
|-------|--------|
| `npx tsc --noEmit` | pass |
| `npm run lint` | pass |
| `npm test` (172 tests, DB tests on local Postgres) | 171 pass, 1 fail (see below) |
| `next build` (isolated dist dir) | pass |
| 25 parallel submissions, same email (mixed case/whitespace) | exactly 1 created |
| Parallel submissions, same Idempotency-Key | exactly 1 created; others replay without access code |
| Parallel same key + same email (found a real bug: loser got 409; fixed) | pass |
| Parallel different/no email | all succeed, unique Tracking IDs |
| 30 parallel wrong OTP guesses | attempts never exceed max |
| 8 parallel correct OTP verifications | consumed exactly once; reuse and expiry rejected |
| Migration 11 run twice on legacy-style data | idempotent; every pre-existing column value unchanged |
| Reconcile dry-run / apply / re-run / rollback | dry run writes nothing; apply loses no row or history; rollback restores |

The failing test (`Overview renders exactly one QueueOverview`) inspects `app/overview/page.tsx`, a staged file from
in-progress UI work; it is unrelated to this change and was not touched.
Two previously failing tests in `tests/tracking-id.test.ts` had stale fixtures (admin without verified email; missing Next
request context; expectation of `PENDING_REVIEW` contradicting the "active immediately" rule). I fixed the fixtures.

## 7. Other findings

| Severity | Finding | Status |
|----------|---------|--------|
| High | `tests/auth-security.test.ts` and `tests/admin-management.test.ts` write to whatever `DATABASE_URL` is (Prisma auto-loads `.env`), i.e. **a plain `npm test` writes to the production database**. | Not changed. Recommend a guard like the one in `email-identity.test.ts`. |
| Medium | OTP attempt budget raceable by parallel guesses. | Fixed + tested. |
| Medium | Admin create / CSV import bypassed duplicate rules. | Fixed + tested (import path). |
| Low | Public `GET /api/applicants/[id]` uses a deny-list of private fields. | Mitigated for new columns; an allow-list is recommended. |
| Low | Login explicitly distinguishes "no match" (a product decision documented in the code), so the 409 on submit also confirms an email is registered. Rate limited. | Accepted risk. |

## 8. Remaining risks and not covered

- **Email is optional on the form.** Entries without email cannot be deduplicated, and a lost access code is
  unrecoverable. Making email required (with verification before registration) is a product decision; not done.
- **Squatting:** an entry can be created with someone else's email before it is verified. The real owner can still reach
  it through OTP, but cannot create a second one.
- 19 flagged groups need an administrator decision; there is no admin UI for it (script only, to avoid new UI).
- **Not audited in depth** (time): frontend effect/fetch loops on every route, N+1/index review, analytics/queue-position
  accuracy and timezone handling, admin interfaces. The service worker was reviewed (static assets only, never API/private
  routes, clears on logout) and looked correct. These should be a follow-up.
- Route-level tests for the admin create endpoint were not written.
