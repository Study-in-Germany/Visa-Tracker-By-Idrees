# Email Broadcasts: setup and operations

Admin area: **Email Broadcasts** (`/admin/email`). Overview, Campaigns, Create Broadcast, Templates, Audience, Resource Library, Analytics, Email Settings.

Everything here is implemented against the real database and mail transport. Nothing is simulated. See [Verification status](#verification-status) for exactly what has and has not been tested.

## 1. Architecture

| Concern | Implementation |
| --- | --- |
| Content model | Structured, versioned block document (`lib/broadcast/blocks.ts`). Templates and campaigns store this JSON, never raw HTML. |
| Rendering | Own table-based email renderer with inline CSS, 600 px default width, responsive stacking, dark-mode hints, plain-text twin (`lib/broadcast/render.ts`). Chosen over React Email/MJML to keep one pure module shared by the editor preview, server and tests, with no extra build step. |
| Sanitising | Allow-list HTML sanitiser, URL allow-list (`https`, `http`, `mailto`, `tel`), colour/number validation. Applied to every document on save and on every import. |
| Transport | `MailTransport` interface (`lib/broadcast/transport.ts`). One implementation today: pooled Nodemailer SMTP. SES/Brevo/Resend/Postmark adapters can implement the same interface. Separate from OTP/account mail (`lib/email/*`), which is untouched. |
| Queue | **Database-backed** (Postgres). Chosen because the app already runs on Vercel + Postgres with no Redis. Recipients are rows claimed with `FOR UPDATE SKIP LOCKED`; a Postgres advisory lock keeps one worker active. |
| Worker | `runBroadcastWorker()` is called by `GET /api/cron/broadcast` (needs `CRON_SECRET`), by `npm run worker:broadcast` (long-running process), and briefly after "Send now". |
| Storage | S3-compatible (Cloudflare R2 recommended). Browser uploads directly with a signed URL. Public bucket for images, private bucket for restricted files. |

### Sending guarantees

* One individual message per recipient. `To` is always a single address. No Cc/Bcc.
* `UNIQUE(campaignId, email)` plus compare-and-set on campaign status prevents duplicate recipients and double-submits.
* Suppression and unsubscribe are re-checked immediately before each send.
* **Ambiguous failures are never resent automatically.** A timeout/reset after the message may have been transmitted, or a worker crash mid-send, marks the recipient `UNCERTAIN`. Review these manually.
* 4xx deferrals retry with exponential backoff (2, 10, 45, 180 minutes, then fail).
* Hard bounces (550/551/553/554 with a mailbox-unknown reason) add the address to the suppression list.
* Rejected SMTP credentials pause the campaign. A batch where 40% or more of recipients are permanently rejected pauses the campaign automatically.
* Hourly and daily caps are enforced across all campaigns.
* Sent campaigns keep an immutable snapshot (content, subject, preview text, sender, audience summary). Only `DRAFT` campaigns can be edited.

## 2. Environment variables

Credentials are environment-only. They are never returned by any API.

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `SITE_URL` | yes | Existing. `SITE_URL` must be `https://` in production: unsubscribe and resource links are built from it. `AUTH_SECRET` also signs click and upload tokens. |
| `BROADCAST_SMTP_HOST` / `_PORT` / `_USER` / `_PASS` / `_SECURE` | yes (recommended) | Marketing SMTP. Falls back to `SMTP_*` / `GMAIL_*` if empty. Using the same account as OTP mail is allowed but not recommended. |
| `BROADCAST_ALLOWED_SENDER_DOMAINS` | no | Extra domains admins may use in sender addresses. The SMTP account's domain is always allowed. |
| `BROADCAST_DKIM_SELECTOR` | no | Lets the DNS check confirm your DKIM record. |
| `BROADCAST_TEST_RECIPIENTS` | no | Extra addresses that may receive test emails. The admin's own address is always allowed. No other address can be a test target. |
| `BROADCAST_UNSUBSCRIBE_MAILTO` | no | Adds a `mailto:` option to `List-Unsubscribe`. |
| `BROADCAST_EMAILS_PER_HOUR`, `_PER_DAY`, `_MAX_RECIPIENTS`, `_BATCH_SIZE`, `_CONCURRENCY`, `_MAX_CONCURRENT_CAMPAIGNS`, `_MAX_IMPORT_ROWS`, `_MAX_IMAGE_MB`, `_MAX_RESOURCE_MB`, `_MAX_STORAGE_MB` | no | Defaults. Overridable in Email Settings (stored in the database). |
| `BROADCAST_SMTP_MAX_PER_SECOND`, `BROADCAST_SMTP_CONNECTIONS` | no | Pacing and pool size. |
| `BROADCAST_TIMEZONE` | no | Default scheduling time zone (IANA name). Timestamps are stored in UTC. |
| `BROADCAST_TRACK_CLICKS` | no | `true` allows click tracking (still opt-in per campaign). Default off. |
| `BROADCAST_TRANSPORT` | no | `smtp` (only value today). |
| `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL`, `S3_ENDPOINT`, `S3_REGION` | yes in production | Public bucket (images). Same variables as accommodation photos. |
| `S3_PRIVATE_BUCKET` | for restricted files | Private bucket for restricted resources. Public resources also use it when set, so every original lives in one place. Without it, restricted uploads are refused in production. |
| `CRON_SECRET` | yes for scheduling | 16+ characters. Bearer token for `/api/cron/broadcast`. |

## 3. SMTP configuration

Pick a provider that fits your volume. Gmail/Workspace SMTP works for small, consented lists; a transactional/bulk provider is better as the list grows.

| Provider | SMTP host | Notes |
| --- | --- | --- |
| Gmail with App Password | `smtp.gmail.com:587` | About 500 recipients/day. From address must be the account or a verified alias. Fine for early, small lists. |
| Google Workspace | `smtp.gmail.com:587` or `smtp-relay.gmail.com` | About 2,000/day. |
| Brevo | `smtp-relay.brevo.com:587` | Free tier has a daily cap. Provides bounce/complaint handling you can not see over plain SMTP. |
| Amazon SES | `email-smtp.<region>.amazonaws.com:587` | Pay per message. Production access request needed. |
| Postmark / Resend | Provider SMTP endpoint | Postmark separates Broadcast and Transactional streams, which suits this app. |

TLS: the transport requires STARTTLS on port 587 (or implicit TLS on 465) with certificate validation and TLS 1.2+.

**Cost:** SMTP itself has no per-email fee in this app. Provider costs depend on your plan. Review a provider's pricing before moving beyond free quotas. Nothing here enables a paid service by itself.

## 4. DNS and sender authentication

Use a dedicated sending subdomain (for example `news.yourdomain.com`) so marketing reputation is separate from login and OTP mail. Do not rotate domains or identities to escape reputation problems.

1. **SPF**: a single TXT record on the sending domain that includes your provider, e.g. `v=spf1 include:_spf.google.com ~all` (use your provider's value).
2. **DKIM**: enable DKIM in your provider and publish the TXT/CNAME it gives you. Set `BROADCAST_DKIM_SELECTOR` to the selector so the check can confirm it.
3. **DMARC**: TXT at `_dmarc.<domain>`, start with monitoring: `v=DMARC1; p=none; rua=mailto:dmarc@<domain>`. Move to `quarantine` once reports are clean.
4. **Alignment**: the `From` domain must match the SPF or DKIM domain. The app refuses sender addresses outside approved domains.
5. **Reverse DNS / TLS**: handled by the provider for hosted SMTP. Required only if you run your own mail server.
6. **Reply-to**: use a mailbox that is actually monitored. People replying is a strong positive signal.
7. **Google Postmaster Tools**: add and verify your sending domain at postmaster.google.com and watch spam rate (keep under 0.1%, never reach 0.3%), domain reputation and authentication. This app cannot read those dashboards; check them regularly during the first sends.

In **Email Settings → Sender identities**, add the sender, press **Check DNS**, then **Verify**. Verification requires a successful SMTP login plus SPF and DMARC records. Campaigns can only use verified, active senders.

## 5. Object storage (Cloudflare R2 example)

1. Create a **public** bucket and attach a custom domain (or r2.dev for testing). Set `S3_BUCKET`, `S3_PUBLIC_URL` to that domain.
2. Create a **private** bucket with no public access. Set `S3_PRIVATE_BUCKET`.
3. Create an API token with read/write on both buckets. Set `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_ENDPOINT=https://<account>.r2.cloudflarestorage.com`, `S3_REGION=auto`.
4. Add a CORS rule to **both** buckets so browsers can upload directly:

```json
[{
  "AllowedOrigins": ["https://your-site.example"],
  "AllowedMethods": ["PUT"],
  "AllowedHeaders": ["content-type"],
  "MaxAgeSeconds": 3600
}]
```

Behaviour:

* Images are public, permanent HTTPS URLs on the CDN, never signed or expiring. The original is stored untouched. When the original is wider than 1200 px, or WebP, a separate 1200 px email variant is generated (JPEG quality 90 / PNG lossless). That variant is what blocks use, so the 600 px layout stays sharp on high-density phones.
* Resource originals are stored byte for byte. SHA-256 and exact size are computed by streaming the stored object and saved with the resource.
* Downloads: the email links to `/resources/<slug>`. The Download button calls `/api/resources/<slug>/download`, which redirects to a 5-minute presigned URL with the original filename and content type. File bytes never pass through the app server.
* Restricted resources require a signed-in session.
* Development without S3 variables uses local disk under `.data/uploads`. Production never does.

## 6. Queue and worker

Choose one (they can coexist):

* **Vercel Cron**: add `{ "path": "/api/cron/broadcast", "schedule": "* * * * *" }` to `vercel.json`. Per-minute schedules need a paid plan; Hobby allows once a day only. The repository's `vercel.json` is not changed automatically so deploys on Hobby keep working.
* **External pinger** (cron-job.org, GitHub Actions, UptimeRobot): `GET https://your-site/api/cron/broadcast` every minute with header `Authorization: Bearer $CRON_SECRET`.
* **Long-running worker**: `npm run worker:broadcast` on any host with Node and database access.

"Send now" also runs the worker for about 8 seconds, and an open campaign page nudges it, but real sending continues without any browser.

## 7. Subscription and consent model

* Each address has one `EmailSubscription` row with status, consent source/time and an unguessable token. Suppression (`EmailSuppression`) overrides everything.
* Marketing consent is **separate** from tracking. Being a tracked student does not make someone eligible. They become eligible when subscribed, or when an administrator ticks the consent confirmation for that source (students, manual list, import file). That confirmation is recorded in the audit log and creates a subscription row with consent source `admin_attested:*`. You are legally responsible for it being true.
* Imports never subscribe anyone by themselves and **never re-subscribe** an unsubscribed or suppressed address.
* Account/security mail (OTP, recovery) is unaffected by marketing unsubscribes.
* Every email has a visible unsubscribe link and preferences link (a footer is added automatically if removed) and `List-Unsubscribe` + `List-Unsubscribe-Post: List-Unsubscribe=One-Click` (RFC 8058). The one-click endpoint is `POST /api/email/public/unsubscribe/<token>`, needs no login, and `GET` never changes state, so link scanners cannot unsubscribe anyone. The web page asks for a button press.
* Public pages: `/email/unsubscribe/<token>`, `/email/preferences/<token>`.

## 8. Sending limits

Configured in Email Settings: emails per hour and per day (all campaigns combined), recipients per campaign, concurrent campaigns, batch size, concurrency, import size, image/resource size, total storage. Defaults are conservative. Warm up a new domain gradually: start with a few hundred engaged recipients and raise the hourly/daily caps over weeks. Never assume a provider allows unlimited sending.

## 9. Monitoring

* Campaign page: live counts per status, notable events (bounces, failures, uncertain, auth failures).
* Analytics page: event totals and per-campaign table.
* Automatic pauses: rejected credentials; 40% or more permanent rejections in a batch.
* Audit log (`EmailAuditLog`): campaign create/send/schedule/cancel/pause/resume, test sends, sender changes, settings, uploads, consent attestations.
* Outside the app: Google Postmaster Tools, DMARC aggregate reports, your provider dashboard.

## 10. Deployment

1. Apply the additive migration: `npx prisma migrate deploy` (creates the `Email*` tables only; touches no existing table). The repository's `build` script does not run migrations.
2. Set the environment variables above, including `CRON_SECRET` and the S3 variables, then deploy.
3. Open **Email Settings**: confirm SMTP, storage and cron checks are green, add a sender, check DNS, verify.
4. Add subscribers (Audience page) or import a consented list.
5. Create a broadcast, send a **test email to yourself**, check it in Gmail/Outlook/Apple Mail on desktop and phone.
6. Send a small first campaign, watch Postmaster Tools, then scale gradually.

## 11. Outstanding manual infrastructure requirements

* Publish SPF, DKIM and DMARC records for the sending domain.
* Create R2/S3 buckets, CORS rules and credentials.
* Schedule the worker (cron, pinger or long-running process).
* Run `prisma migrate deploy` against the production database.
* Set up Google Postmaster Tools.
* Decide on a dedicated SMTP provider if volume or deliverability needs it.

## 12. Known limitations (read before relying on it)

* **Delivery is not confirmed.** Over SMTP the app only knows the receiving server accepted the message. The UI says "Accepted by server" and never "Delivered". Inbox, spam and Promotions placement cannot be known or guaranteed. Promotions is a normal Gmail category.
* **Asynchronous bounces and complaints are not ingested.** Synchronous SMTP rejections are recorded and suppressed. Later bounce emails and spam-complaint feedback loops need a provider with webhooks; the transport interface and `EmailDeliveryEvent` table are ready for that, but no webhook receiver exists yet.
* **Open tracking is not implemented** (privacy proxies make it unreliable). Click tracking exists, is off by default, and counts include security scanners.
* **Saved audience segments**: the `EmailAudienceSegment` table exists but there is no UI for saving segments. Filters are applied directly in the composer.
* **Applicant-facing opt-in**: there is no toggle on the applicant dashboard yet. Subscribers are added by administrators (with a consent source) or via the consent confirmation described above.
* The queue is Postgres based. It suits thousands of recipients per day, not millions.
* Email-client rendering was reasoned from compatibility practice and checked against generated HTML in unit tests. It was **not** tested in real Gmail/Outlook/Apple Mail clients here.

## Verification status

| Area | Status |
| --- | --- |
| Block sanitising, URL allow-list, header-injection guard | Unit tested (`tests/broadcast-content.test.ts`) |
| HTML/text rendering, personalisation and fallbacks, escaping, mandatory unsubscribe footer, 8+ templates, Markdown/TXT import | Unit tested |
| CSV, XLSX, TXT and Markdown parsing, column detection, email validation | Unit tested with fixtures (`tests/broadcast-recipients.test.ts`) |
| Preflight rules, time-zone conversion | Unit tested |
| Worker: individual sends, idempotency, suppression recheck, bounces, retries with backoff, uncertain handling, crash recovery, auth pause, auto-pause, rate caps, scheduling, cancelled/paused skipped | Tested against an **in-memory Prisma stand-in**. The raw SQL claim (`FOR UPDATE SKIP LOCKED`), advisory lock and Postgres constraints were **not** exercised against a real PostgreSQL in this environment |
| Signed tokens, presigned URL shape, upload type checks, unsubscribe flow, admin-guard coverage of every route, additive migration, OTP transport separation | Tested (`tests/broadcast-security.test.ts`) |
| Real SMTP delivery, real bucket upload/download byte equality, Postgres migration, browser UI and layout checks on desktop/phone, visual regression | **Not verified here.** Follow section 10 on a staging environment. No real emails were sent during development. |
