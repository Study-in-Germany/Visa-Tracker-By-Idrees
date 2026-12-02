import "next/dist/server/node-environment";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { after, before, beforeEach, describe, it } from "node:test";
import type { PrismaClient } from "@prisma/client";
import { NextRequest } from "next/server";
import { staticGenerationAsyncStorage } from "next/dist/client/components/static-generation-async-storage.external";

const url = process.env.TEST_DATABASE_URL;
// Safety: these tests create and drop data. Only ever run them against a throwaway LOCAL database.
const isLocal = !!url && /@(localhost|127\.0\.0\.1)[:/]/.test(url);
if (url && !isLocal) throw new Error("TEST_DATABASE_URL must point at localhost; refusing to run against a remote database.");

describe("one email = one entry (PostgreSQL, real parallel requests)", { skip: !isLocal }, () => {
  const schema = `email_identity_${randomUUID().replaceAll("-", "")}`;
  let db: PrismaClient;
  let create: typeof import("../lib/create-applicant").createApplicantWithTrackingId;
  let errs: typeof import("../lib/identity/email");
  let replayErr: typeof import("../lib/create-applicant").SubmissionReplayError;
  let submit: typeof import("../app/api/applicants/route").POST;
  let otp: typeof import("../lib/otp");

  before(async () => {
    const u = new URL(url!);
    u.searchParams.set("schema", schema);
    process.env.DATABASE_URL = u.toString();
    process.env.DIRECT_URL = u.toString();
    process.env.AUTH_SECRET = "email-identity-tests-only-secret";
    execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--skip-generate"], { env: process.env, stdio: "pipe" });
    db = (await import("../lib/db")).prisma as unknown as PrismaClient;
    const m = await import("../lib/create-applicant");
    create = m.createApplicantWithTrackingId;
    replayErr = m.SubmissionReplayError;
    errs = await import("../lib/identity/email");
    submit = (await import("../app/api/applicants/route")).POST;
    otp = await import("../lib/otp");
  });
  beforeEach(async () => {
    await db.emailOtp.deleteMany();
    await db.applicant.deleteMany();
  });
  after(async () => {
    await db.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    await db.$disconnect();
  });

  const entry = (over: Record<string, unknown> = {}) => ({
    name: "Test Student", accessCodeHash: "hash", consulate: "Islamabad",
    history: { create: [{ visaStatus: "WAITING_LIST" as const, note: "Test" }] }, ...over,
  });
  const count = () => db.applicant.count();

  it("treats case and surrounding whitespace as the same identity and stores the canonical form", async () => {
    const first = await create(entry({ email: "  Student@Example.COM " }));
    assert.equal(first.email, "student@example.com");
    assert.equal(first.emailKey, "student@example.com");
    for (const variant of ["student@example.com", "STUDENT@EXAMPLE.COM", " student@Example.com\t"]) {
      await assert.rejects(create(entry({ email: variant })), errs.EmailAlreadyRegisteredError);
    }
    assert.equal(await count(), 1);
  });

  it("25 simultaneous submissions with the same email create exactly one entry", async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 25 }, (_, i) => create(entry({ name: `Student ${i}`, email: i % 2 ? "Race@Example.com" : " race@example.com " }))),
    );
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    for (const r of results) if (r.status === "rejected") assert.ok(r.reason instanceof errs.EmailAlreadyRegisteredError, String(r.reason));
    assert.equal(await count(), 1);
  });

  it("parallel submissions with different or no email all succeed with unique Tracking IDs", async () => {
    const rs = await Promise.all(Array.from({ length: 12 }, (_, i) => create(entry(i % 3 === 0 ? {} : { email: `s${i}@example.com` }))));
    assert.equal(new Set(rs.map((r) => r.publicId)).size, 12);
    assert.equal(await count(), 12);
  });

  it("a repeated Idempotency-Key never creates a second entry, even in parallel", async () => {
    const key = "idem-key-0123456789abcdef";
    const results = await Promise.allSettled(Array.from({ length: 10 }, () => create(entry({ submissionKey: key }))));
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    for (const r of results) if (r.status === "rejected") assert.ok(r.reason instanceof replayErr);
    assert.equal(await count(), 1);
  });

  it("a legacy un-keyed duplicate still blocks creation until reconciled, but suspended ones do not", async () => {
    await db.applicant.create({ data: { publicId: "PK-ISB-19000", name: "Legacy", accessCodeHash: "h", email: "Legacy@Example.com", consulate: "Islamabad" } });
    await assert.rejects(create(entry({ email: "legacy@example.com" })), errs.EmailAlreadyRegisteredError);
    await db.applicant.update({ where: { publicId: "PK-ISB-19000" }, data: { approval: "REJECTED" } });
    await assert.doesNotReject(create(entry({ email: "legacy@example.com" })));
  });

  it("the database itself rejects a second entry for one canonical email", async () => {
    await db.applicant.create({ data: { publicId: "PK-ISB-19001", name: "A", accessCodeHash: "h", email: "x@example.com", emailKey: "x@example.com", consulate: "Islamabad" } });
    await assert.rejects(
      db.applicant.create({ data: { publicId: "PK-ISB-19002", name: "B", accessCodeHash: "h", email: "x@example.com", emailKey: "x@example.com", consulate: "Islamabad" } }),
      (e: unknown) => errs.isUniqueViolation(e, "emailKey"),
    );
  });

  describe("public submit route", () => {
    // revalidatePath needs a Next request context; supply the minimum it checks for.
    const inNext = <T>(fn: () => Promise<T>) =>
      staticGenerationAsyncStorage.run({ incrementalCache: { revalidateTag: async () => {} }, urlPathname: "/", isStaticGeneration: false } as never, fn);
    const post = (body: object, key?: string) => inNext(() => submit(new NextRequest("http://localhost/api/applicants", {
      method: "POST", body: JSON.stringify(body),
      headers: { "content-type": "application/json", "x-forwarded-for": `10.0.0.${Math.floor(Math.random() * 250)}`, ...(key ? { "idempotency-key": key } : {}) },
    })));
    const form = (email: string) => ({ name: "Amina Tariq", consulate: "Islamabad", email, waitingListDate: "2026-05-11" });

    it("new student is registered immediately; resubmitting the email yields 409 that discloses nothing", async () => {
      const ok = await post(form("amina@example.com"));
      assert.equal(ok.status, 201);
      const created = await ok.json();
      assert.ok(created.accessCode && created.publicId);
      assert.equal(created.applicant.emailKey, undefined);
      assert.equal(created.applicant.submissionKey, undefined);

      const dup = await post({ ...form("AMINA@example.com "), name: "Someone Else", university: "TU Berlin" });
      assert.equal(dup.status, 409);
      const body = await dup.json();
      assert.equal(body.code, "EMAIL_ALREADY_REGISTERED");
      assert.ok(!JSON.stringify(body).includes(created.publicId), "must not reveal the existing Tracking ID");
      assert.equal(await count(), 1);
      const row = await db.applicant.findFirstOrThrow();
      assert.equal(row.name, "Amina Tariq", "existing entry must never be overwritten by a resubmission");
    });

    it("retry with the same Idempotency-Key returns the same entry without a second row or access code", async () => {
      const key = randomUUID();
      const rs = await Promise.all([post(form("retry@example.com"), key), post(form("retry@example.com"), key), post(form("retry@example.com"), key)]);
      const bodies = await Promise.all(rs.map((r) => r.json()));
      assert.equal(rs.filter((r) => r.status === 201).length, 1);
      assert.equal(new Set(bodies.map((x) => x.publicId)).size, 1);
      rs.forEach((r, i) => { if (r.status !== 201) { assert.equal(r.status, 200); assert.equal(bodies[i].accessCode, undefined); } });
      assert.equal(await count(), 1);
      const later = await post(form("retry@example.com"), key);
      assert.equal(later.status, 200);
    });
  });

  describe("OTP concurrency", () => {
    it("parallel wrong guesses can never exceed the attempt budget", async () => {
      const issued = await otp.issueOtp({ email: "o@example.com", purpose: "LOGIN" });
      assert.ok(issued.ok);
      const wrong = issued.code === "000000" ? "111111" : "000000";
      await Promise.all(Array.from({ length: 30 }, () => otp.verifyOtp({ email: "o@example.com", purpose: "LOGIN", code: wrong })));
      const row = await db.emailOtp.findFirstOrThrow();
      assert.ok(row.attempts <= row.maxAttempts, `attempts ${row.attempts} > ${row.maxAttempts}`);
      assert.deepEqual(await otp.verifyOtp({ email: "o@example.com", purpose: "LOGIN", code: issued.code }), { ok: false, reason: "INVALID" });
    });

    it("a correct code is consumed exactly once under parallel verification, and cannot be reused", async () => {
      const issued = await otp.issueOtp({ email: "p@example.com", purpose: "LOGIN" });
      assert.ok(issued.ok);
      const rs = await Promise.all(Array.from({ length: 8 }, () => otp.verifyOtp({ email: "P@example.com", purpose: "LOGIN", code: issued.code })));
      assert.equal(rs.filter((r) => r.ok).length, 1);
      assert.equal((await otp.verifyOtp({ email: "p@example.com", purpose: "LOGIN", code: issued.code })).ok, false);
    });

    it("an expired code is rejected", async () => {
      const issued = await otp.issueOtp({ email: "e@example.com", purpose: "LOGIN" });
      assert.ok(issued.ok);
      await db.emailOtp.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
      assert.deepEqual(await otp.verifyOtp({ email: "e@example.com", purpose: "LOGIN", code: issued.code }), { ok: false, reason: "EXPIRED" });
    });
  });

  describe("production migration 11 on legacy data", () => {
    const sql = readFileSync("prisma/migrations/11_email_identity_uniqueness/migration.sql", "utf8")
      .split("\n").filter((l) => !l.trim().startsWith("--")).join("\n")
      .split(/;\s*\n/).map((s) => s.trim()).filter(Boolean);
    const run = async () => { for (const stmt of sql) await db.$executeRawUnsafe(stmt); };

    it("is idempotent, keys unique emails, leaves duplicates for reconciliation and loses no row or value", async () => {
      const mk = (publicId: string, email: string | null, extra = {}) =>
        db.applicant.create({ data: { publicId, name: publicId, accessCodeHash: "h", email, consulate: "Islamabad", waitingListDate: new Date("2026-01-05"), ...extra } });
      await mk("PK-ISB-10001", "Solo@Example.com ");
      await mk("PK-ISB-10392", "dup@example.com", { university: "BTU Cottbus" });
      await mk("PK-ISB-10393", " DUP@example.com");
      await mk("PK-ISB-10394", null);
      const before = await db.applicant.findMany({ orderBy: { publicId: "asc" } });

      await run(); await run();

      const after = await db.applicant.findMany({ orderBy: { publicId: "asc" } });
      assert.equal(after.length, before.length);
      for (let i = 0; i < before.length; i++) {
        const { emailKey: _a, updatedAt: _u1, ...b } = before[i];
        const { emailKey: _b, updatedAt: _u2, ...a } = after[i];
        assert.deepEqual(a, b, "every pre-existing column value must be unchanged");
      }
      const key = (id: string) => after.find((r) => r.publicId === id)!.emailKey;
      assert.equal(key("PK-ISB-10001"), "solo@example.com");
      assert.equal(key("PK-ISB-10392"), null);
      assert.equal(key("PK-ISB-10393"), null);
      assert.equal(key("PK-ISB-10394"), null);
    });
  });
});
