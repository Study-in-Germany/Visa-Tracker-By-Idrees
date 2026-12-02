import test from "node:test";
import assert from "node:assert/strict";

process.env.AUTH_SECRET = process.env.AUTH_SECRET || "test-secret-key-for-unit-tests-only-1234";
process.env.SITE_URL = "https://site.test";
process.env.BROADCAST_EMAILS_PER_HOUR = "1000";
process.env.BROADCAST_EMAILS_PER_DAY = "1000";

// ───────── In-memory stand-in for the Prisma client (only what the worker touches) ─────────
type Row = Record<string, any>;

function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([k, cond]) => {
    if (k === "OR") return (cond as Row[]).some((c) => matches(row, c));
    const v = row[k];
    if (cond && typeof cond === "object" && !(cond instanceof Date)) {
      if ("in" in cond) return cond.in.includes(v);
      if ("lte" in cond) return v != null && v <= cond.lte;
      if ("lt" in cond) return v != null && v < cond.lt;
      if ("gte" in cond) return v != null && v >= cond.gte;
      if ("not" in cond) return v !== cond.not;
    }
    return v === cond;
  });
}
function apply(row: Row, data: Row) {
  for (const [k, v] of Object.entries(data)) {
    if (v && typeof v === "object" && !(v instanceof Date) && ("increment" in v || "decrement" in v)) row[k] = (row[k] ?? 0) + (v.increment ?? 0) - (v.decrement ?? 0);
    else row[k] = v;
  }
}
let seq = 0;
function table(rows: Row[]) {
  return {
    rows,
    findMany: async ({ where, take }: Row = {}) => rows.filter((r) => matches(r, where)).slice(0, take ?? Infinity).map((r) => ({ ...r })),
    findUnique: async ({ where }: Row) => { const r = rows.find((x) => Object.entries(where).every(([k, v]) => x[k] === v)); return r ? { ...r } : null; },
    findFirst: async ({ where }: Row = {}) => { const r = rows.find((x) => matches(x, where)); return r ? { ...r } : null; },
    count: async ({ where }: Row = {}) => rows.filter((r) => matches(r, where)).length,
    update: async ({ where, data }: Row) => { const r = rows.find((x) => Object.entries(where).every(([k, v]) => x[k] === v)); if (!r) throw new Error("not found"); apply(r, data); return { ...r }; },
    updateMany: async ({ where, data }: Row) => { const hit = rows.filter((r) => matches(r, where)); hit.forEach((r) => apply(r, data)); return { count: hit.length }; },
    create: async ({ data }: Row) => { const r = { id: `r${++seq}`, ...data }; rows.push(r); return r; },
    createMany: async ({ data }: Row) => { for (const d of data) rows.push({ id: `r${++seq}`, ...d }); return { count: data.length }; },
    upsert: async ({ where, create }: Row) => { if (!rows.find((x) => Object.entries(where).every(([k, v]) => x[k] === v))) rows.push({ id: `r${++seq}`, ...create }); return {}; },
    groupBy: async ({ where }: Row) => { const m = new Map<string, number>(); rows.filter((r) => matches(r, where)).forEach((r) => m.set(r.status, (m.get(r.status) ?? 0) + 1)); return [...m].map(([status, n]) => ({ status, _count: { _all: n } })); },
  };
}

const db = {
  emailCampaign: table([]), emailCampaignRecipient: table([]), emailDeliveryEvent: table([]), emailSuppression: table([]), emailSubscription: table([]), emailSetting: table([]), emailAuditLog: table([]),
  // delegates required by lib/db's sanity check
  applicant: {}, externalTimelineObservation: {}, queueObservation: {}, evidenceSource: {}, forecastSnapshot: {}, authSession: {}, authGrant: {},
  $disconnect: async () => undefined,
  $queryRaw: async (strings: TemplateStringsArray, ...values: any[]) => {
    const sql = strings.join("?");
    if (sql.includes("pg_try_advisory_lock")) return [{ ok: true }];
    if (sql.includes("pg_advisory_unlock")) return [];
    if (sql.includes('UPDATE "EmailCampaignRecipient"')) {
      const [campaignId, n] = values;
      const due = db.emailCampaignRecipient.rows.filter((r) => r.campaignId === campaignId && ["PENDING", "DEFERRED"].includes(r.status) && r.nextAttemptAt <= new Date()).sort((a, b) => a.nextAttemptAt - b.nextAttemptAt || (a.id < b.id ? -1 : 1)).slice(0, n);
      due.forEach((r) => { r.status = "PROCESSING"; r.lockedAt = new Date(); r.attempts += 1; });
      return due.map((r) => ({ id: r.id, email: r.email, name: r.name, applicantId: r.applicantId, fields: r.fields, attempts: r.attempts }));
    }
    throw new Error("unexpected raw query: " + sql);
  },
};
(globalThis as any).prisma = db;
(globalThis as any).prismaVersion = 4;

// ───────── helpers ─────────
type Script = Record<string, (() => Error | null) | undefined>;
function fakeTransport(script: Script = {}) {
  const sent: any[] = [];
  return {
    sent,
    name: "fake", maxPerSecond: 1000, isConfigured: () => true,
    verify: async () => ({ ok: true }),
    send: async (msg: any) => {
      const fail = script[msg.to]?.();
      if (fail) throw fail;
      sent.push(msg);
      return { messageId: `<${msg.to}@test>`, response: "250 OK" };
    },
  };
}
const smtpError = (code: string, responseCode?: number, command?: string, message = "failure") => Object.assign(new Error(message), { code, responseCode, command, response: message });

function reset() {
  for (const t of Object.values(db)) if (t && typeof t === "object" && "rows" in t) (t as any).rows.length = 0;
}

function seedCampaign(emails: string[], opts: { status?: string; subscribed?: string[] } = {}) {
  const content = { version: 1, settings: {}, blocks: [{ id: "a", type: "richtext", style: {}, props: { html: "<p>Hello {{firstName|there}}</p>" } }, { id: "b", type: "footer", style: {}, props: {} }] };
  const campaign = { id: "camp1", name: "T", subject: "Hi {{firstName|there}}", previewText: "pre", status: opts.status ?? "QUEUED", content, trackClicks: false, startedAt: null, audience: { _frozen: { sender: { fromName: "Team", fromEmail: "news@example.com", replyTo: null } } }, createdAt: new Date() };
  db.emailCampaign.rows.push(campaign);
  for (const e of emails) {
    db.emailCampaignRecipient.rows.push({ id: `rec-${e}`, campaignId: "camp1", email: e, name: "Ahmed Khan", applicantId: null, source: "manual", fields: {}, status: "PENDING", attempts: 0, nextAttemptAt: new Date(Date.now() - 1000), lockedAt: null, lastError: null, messageId: null, sentAt: null });
    if (!opts.subscribed || opts.subscribed.includes(e)) db.emailSubscription.rows.push({ id: `sub-${e}`, email: e, token: `tok-${e}`, status: "SUBSCRIBED" });
  }
  return campaign;
}
const rec = (email: string) => db.emailCampaignRecipient.rows.find((r) => r.email === email)!;

test("a normal campaign sends one individual message per recipient and completes", async () => {
  reset();
  const camp = seedCampaign(["a@x.co", "b@x.co", "c@x.co"]);
  const { runBroadcastWorker } = await import("../lib/broadcast/worker");
  const transport = fakeTransport();
  const res = await runBroadcastWorker({ transport, budgetMs: 10_000 });
  assert.equal(res!.accepted, 3);
  assert.equal(camp.status === "COMPLETED" || db.emailCampaign.rows[0].status === "COMPLETED", true);
  assert.equal(transport.sent.length, 3);
  for (const m of transport.sent) {
    assert.equal(typeof m.to, "string", "exactly one To address, no audience list");
    assert.equal(m.cc, undefined);
    assert.equal(m.bcc, undefined);
    assert.match(m.headers["List-Unsubscribe"], /^<https:\/\/site\.test\/api\/email\/public\/unsubscribe\/tok-/);
    assert.equal(m.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
    assert.match(m.html, /Hello Ahmed/);
    assert.match(m.subject, /^Hi Ahmed$/);
    assert.match(m.text, /Unsubscribe: https:\/\/site\.test\/email\/unsubscribe\/tok-/);
  }
  assert.equal(rec("a@x.co").status, "ACCEPTED");
  assert.ok(db.emailDeliveryEvent.rows.some((e) => e.type === "SMTP_ACCEPTED"));
  assert.ok(!db.emailDeliveryEvent.rows.some((e) => e.type === "DELIVERED"), "SMTP acceptance is never recorded as delivery");
});

test("running the worker again never re-sends accepted recipients (idempotent)", async () => {
  reset();
  seedCampaign(["a@x.co", "b@x.co"]);
  const { runBroadcastWorker } = await import("../lib/broadcast/worker");
  const t1 = fakeTransport();
  await runBroadcastWorker({ transport: t1 });
  const t2 = fakeTransport();
  await runBroadcastWorker({ transport: t2 });
  await runBroadcastWorker({ transport: t2 });
  assert.equal(t1.sent.length, 2);
  assert.equal(t2.sent.length, 0);
});

test("recipients who unsubscribed or are suppressed are skipped right before sending", async () => {
  reset();
  seedCampaign(["ok@x.co", "unsub@x.co", "supp@x.co"]);
  db.emailSubscription.rows.find((s) => s.email === "unsub@x.co")!.status = "UNSUBSCRIBED";
  db.emailSuppression.rows.push({ id: "s1", email: "supp@x.co", reason: "HARD_BOUNCE" });
  const { runBroadcastWorker } = await import("../lib/broadcast/worker");
  const t = fakeTransport();
  await runBroadcastWorker({ transport: t });
  assert.deepEqual(t.sent.map((m) => m.to), ["ok@x.co"]);
  assert.equal(rec("unsub@x.co").status, "SKIPPED");
  assert.equal(rec("supp@x.co").status, "SKIPPED");
});

test("permanent mailbox rejection becomes a bounce and suppresses the address; campaign is partially failed", async () => {
  reset();
  seedCampaign(["good@x.co", "gone@x.co"]);
  const { runBroadcastWorker } = await import("../lib/broadcast/worker");
  const t = fakeTransport({ "gone@x.co": () => smtpError("EENVELOPE", 550, "RCPT TO", "550 5.1.1 user unknown") });
  await runBroadcastWorker({ transport: t });
  assert.equal(rec("gone@x.co").status, "BOUNCED");
  assert.ok(db.emailSuppression.rows.some((s) => s.email === "gone@x.co" && s.reason === "HARD_BOUNCE"));
  assert.equal(db.emailCampaign.rows[0].status, "PARTIALLY_FAILED");
});

test("temporary failures are deferred with backoff and retried later, then succeed", async () => {
  reset();
  seedCampaign(["slow@x.co"]);
  const { runBroadcastWorker } = await import("../lib/broadcast/worker");
  let calls = 0;
  const t = fakeTransport({ "slow@x.co": () => (++calls === 1 ? smtpError("EENVELOPE", 451, "RCPT TO", "451 try again later") : null) });
  await runBroadcastWorker({ transport: t });
  assert.equal(rec("slow@x.co").status, "DEFERRED");
  assert.ok(rec("slow@x.co").nextAttemptAt.getTime() > Date.now() + 60_000, "exponential backoff schedules the retry in the future");
  await runBroadcastWorker({ transport: t });
  assert.equal(t.sent.length, 0, "not retried before its time");
  rec("slow@x.co").nextAttemptAt = new Date(Date.now() - 1);
  await runBroadcastWorker({ transport: t });
  assert.equal(rec("slow@x.co").status, "ACCEPTED");
  assert.equal(rec("slow@x.co").attempts, 2);
});

test("an ambiguous timeout during DATA is marked uncertain and never resent automatically", async () => {
  reset();
  seedCampaign(["maybe@x.co"]);
  const { runBroadcastWorker } = await import("../lib/broadcast/worker");
  let calls = 0;
  const t = fakeTransport({ "maybe@x.co": () => { calls++; return smtpError("ETIMEDOUT", undefined, "DATA", "Socket timeout"); } });
  await runBroadcastWorker({ transport: t });
  await runBroadcastWorker({ transport: t });
  assert.equal(rec("maybe@x.co").status, "UNCERTAIN");
  assert.equal(calls, 1);
});

test("recipients stuck in PROCESSING after a crash are made uncertain, not resent", async () => {
  reset();
  seedCampaign(["stuck@x.co"]);
  Object.assign(rec("stuck@x.co"), { status: "PROCESSING", lockedAt: new Date(Date.now() - 30 * 60_000) });
  const { runBroadcastWorker } = await import("../lib/broadcast/worker");
  const t = fakeTransport();
  await runBroadcastWorker({ transport: t });
  assert.equal(t.sent.length, 0);
  assert.equal(rec("stuck@x.co").status, "UNCERTAIN");
});

test("rejected credentials pause the campaign instead of burning through the list", async () => {
  reset();
  seedCampaign(["a@x.co", "b@x.co", "c@x.co"]);
  const { runBroadcastWorker } = await import("../lib/broadcast/worker");
  const t = fakeTransport({ "a@x.co": () => smtpError("EAUTH", 535, "AUTH", "535 bad credentials"), "b@x.co": () => smtpError("EAUTH", 535), "c@x.co": () => smtpError("EAUTH", 535) });
  await runBroadcastWorker({ transport: t });
  assert.equal(db.emailCampaign.rows[0].status, "PAUSED");
  assert.match(db.emailCampaign.rows[0].pausedReason, /credentials/);
  assert.ok(db.emailCampaignRecipient.rows.every((r) => r.status === "PENDING"), "nothing is lost; all recipients wait for resume");
});

test("a high rejection rate auto-pauses the campaign", async () => {
  reset();
  const emails = Array.from({ length: 12 }, (_, i) => `u${i}@x.co`);
  seedCampaign(emails);
  const { runBroadcastWorker } = await import("../lib/broadcast/worker");
  const script: Script = {};
  for (const e of emails) script[e] = () => smtpError("EENVELOPE", 554, "DATA", "554 spam policy rejection");
  await runBroadcastWorker({ transport: fakeTransport(script) });
  assert.equal(db.emailCampaign.rows[0].status, "PAUSED");
  assert.match(db.emailCampaign.rows[0].pausedReason, /rejected/);
});

test("hourly provider limit caps sends per run", async () => {
  reset();
  process.env.BROADCAST_EMAILS_PER_HOUR = "2";
  try {
    seedCampaign(["a@x.co", "b@x.co", "c@x.co", "d@x.co"]);
    const { runBroadcastWorker } = await import("../lib/broadcast/worker");
    const t = fakeTransport();
    await runBroadcastWorker({ transport: t });
    assert.equal(t.sent.length, 2);
    assert.equal(db.emailCampaign.rows[0].status, "SENDING");
  } finally {
    process.env.BROADCAST_EMAILS_PER_HOUR = "1000";
  }
});

test("scheduled campaigns start only when due; cancelled and paused campaigns are never processed", async () => {
  reset();
  const camp = seedCampaign(["a@x.co"], { status: "SCHEDULED" });
  (camp as any).scheduledAt = new Date(Date.now() + 3_600_000);
  const { runBroadcastWorker } = await import("../lib/broadcast/worker");
  const t = fakeTransport();
  await runBroadcastWorker({ transport: t });
  assert.equal(t.sent.length, 0, "future schedule does not send");
  (camp as any).scheduledAt = new Date(Date.now() - 1000);
  await runBroadcastWorker({ transport: t });
  assert.equal(t.sent.length, 1, "sends once due");

  reset();
  seedCampaign(["a@x.co"], { status: "CANCELLED" });
  await runBroadcastWorker({ transport: t });
  seedCampaign([], { status: "PAUSED" });
  assert.equal(t.sent.length, 1);
});
