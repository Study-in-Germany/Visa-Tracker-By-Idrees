import { test } from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import { notifyAdminOfContact, submitContactMessage, type ContactDb } from "../lib/contact/service";
import { contactSubmitSchema } from "../lib/contact/validation";

type Row = Record<string, any>;

/** Tiny in-memory stand-in for the ContactMessage table, including the unique idempotencyKey. */
function fakeDb() {
  const rows: Row[] = [];
  let n = 0;
  const matches = (r: Row, where: any): boolean => {
    if (!where) return true;
    if (where.OR) return where.OR.some((w: any) => matches(r, w));
    return Object.entries(where).every(([k, v]: [string, any]) => {
      if (v && typeof v === "object" && "gte" in v) return r[k] >= v.gte;
      return r[k] === v;
    });
  };
  const db = {
    contactMessage: {
      findFirst: async ({ where }: any) => rows.find((r) => matches(r, where)) ?? null,
      findUnique: async ({ where }: any) => rows.find((r) => r.id === where.id) ?? null,
      create: async ({ data }: any) => {
        if (rows.some((r) => r.idempotencyKey === data.idempotencyKey)) {
          throw new Prisma.PrismaClientKnownRequestError("Unique constraint failed", { code: "P2002", clientVersion: "test" });
        }
        const row = { id: `m${++n}`, status: "NEW", notifyStatus: "PENDING", notifyAttempts: 0, notifyError: null, notifiedAt: null, createdAt: new Date(), ...data };
        rows.push(row);
        return { id: row.id };
      },
      update: async ({ where, data }: any) => {
        const r = rows.find((x) => x.id === where.id)!;
        for (const [k, v] of Object.entries(data) as [string, any][]) {
          r[k] = v && typeof v === "object" && "increment" in v ? r[k] + v.increment : v;
        }
        return r;
      },
    },
  };
  return { db: db as unknown as ContactDb, rows };
}

const input = (over: Record<string, unknown> = {}) =>
  contactSubmitSchema.parse({
    name: "Aisha Khan",
    email: "aisha@example.com",
    category: "GERMAN_CLASSES",
    subject: "A1 batch",
    message: "When does the next A1 batch start, and how do I enrol?",
    idempotencyKey: "abcdefghijklmnop1234",
    startedAt: Date.now() - 10_000,
    ...over,
  });

test("a submission is stored and the admin is emailed with the visitor as Reply-To", async () => {
  const { db, rows } = fakeDb();
  const sent: any[] = [];
  const r = await submitContactMessage(input(), {
    ipHash: "h", db, isConfigured: () => true,
    send: async (m) => { sent.push(m); },
  });
  assert.equal(r.ok, true);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "NEW");
  assert.equal(rows[0].notifyStatus, "SENT");
  assert.equal(sent.length, 1);
  assert.match(sent[0].replyTo, /<aisha@example\.com>$/);
  assert.match(sent[0].subject, /German language classes/);
});

test("if email delivery fails the inquiry is still stored and marked FAILED, then a retry can succeed", async () => {
  const { db, rows } = fakeDb();
  const r = await submitContactMessage(input(), {
    ipHash: null, db, isConfigured: () => true,
    send: async () => { throw new Error("SMTP down"); },
  });
  assert.equal(r.ok, true);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].notifyStatus, "FAILED");
  assert.match(rows[0].notifyError, /SMTP down/);

  const outcome = await notifyAdminOfContact(rows[0].id, { db, isConfigured: () => true, send: async () => {} });
  assert.equal(outcome, "SENT");
  assert.equal(rows[0].notifyStatus, "SENT");
  assert.equal(rows[0].notifyAttempts, 2);
  assert.equal(rows[0].notifyError, null);
});

test("with no mail server configured the message is kept and notification is SKIPPED", async () => {
  const { db, rows } = fakeDb();
  const r = await submitContactMessage(input(), { ipHash: null, db, isConfigured: () => false });
  assert.equal(r.ok && r.notify, "SKIPPED");
  assert.equal(rows[0].notifyStatus, "SKIPPED");
});

test("resubmitting with the same key, or the same words from the same address, does not create a duplicate", async () => {
  const { db, rows } = fakeDb();
  const opts = { ipHash: null, db, isConfigured: () => false };
  await submitContactMessage(input(), opts);
  const sameKey = await submitContactMessage(input({ subject: "A different subject" }), opts);
  const sameWords = await submitContactMessage(input({ idempotencyKey: "zzzzzzzzzzzzzzzzzzzz" }), opts);
  assert.equal(sameKey.ok && sameKey.replay, true);
  assert.equal(sameWords.ok && sameWords.replay, true);
  assert.equal(rows.length, 1);
});

test("a different message from the same address is stored separately", async () => {
  const { db, rows } = fakeDb();
  const opts = { ipHash: null, db, isConfigured: () => false };
  await submitContactMessage(input(), opts);
  await submitContactMessage(input({ idempotencyKey: "second-key-1234567890", message: "A completely different question about accommodation." }), opts);
  assert.equal(rows.length, 2);
});
