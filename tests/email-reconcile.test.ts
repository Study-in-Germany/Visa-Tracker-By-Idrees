import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { after, before, describe, it } from "node:test";
import type { PrismaClient } from "@prisma/client";
import { planAll, planGroup, type ReconcileRow } from "../lib/identity/reconcile";

const row = (publicId: string, over: Partial<ReconcileRow> & { fields?: ReconcileRow["fields"] } = {}): ReconcileRow => ({
  id: publicId, publicId, name: "Amina Tariq", email: "a@example.com", consulate: "Islamabad",
  createdAt: new Date(`2026-0${publicId.endsWith("1") ? 1 : 2}-01`), approval: "APPROVED", disabledAt: null,
  emailVerifiedAt: null, sessionCount: 0, listingCount: 0, fields: {}, ...over,
});

describe("duplicate reconciliation planner (pure)", () => {
  it("keeps the original entry when duplicates are compatible and nothing proves ownership", () => {
    const d = planGroup("a@example.com", [row("B2"), row("A1")]);
    assert.equal(d.kind, "RESOLVED");
    assert.equal(d.kind === "RESOLVED" && d.canonicalId, "A1");
  });

  it("is not 'newest wins' and not 'most complete wins'", () => {
    const d = planGroup("a@example.com", [row("A1"), row("B2", { fields: { university: "TU Berlin", program: "CS" } })]);
    assert.equal(d.kind === "RESOLVED" && d.canonicalId, "A1");
    assert.deepEqual(d.kind === "RESOLVED" && d.fill.map((f) => f.field).sort(), ["program", "university"]);
  });

  it("prefers the entry with real ownership evidence over an earlier one", () => {
    const d = planGroup("a@example.com", [row("A1"), row("B2", { sessionCount: 3 })]);
    assert.equal(d.kind === "RESOLVED" && d.canonicalId, "B2");
  });

  it("flags contradicting evidence, different names, different embassies and conflicting dates for admin review", () => {
    assert.equal(planGroup("k", [row("A1", { sessionCount: 1 }), row("B2", { listingCount: 1 })]).kind, "FLAGGED");
    assert.equal(planGroup("k", [row("A1"), row("B2", { name: "Different Person" })]).kind, "FLAGGED");
    assert.equal(planGroup("k", [row("A1"), row("B2", { consulate: "Karachi" })]).kind, "FLAGGED");
    assert.equal(planGroup("k", [row("A1", { fields: { waitingListDate: "2026-01-01" } }), row("B2", { fields: { waitingListDate: "2026-01-02" } })]).kind, "FLAGGED");
  });

  it("never archives a listing owner and ignores already-inactive entries", () => {
    assert.equal(planGroup("k", [row("A1", { listingCount: 1 }), row("B2", { listingCount: 2 })]).kind, "FLAGGED");
    const d = planGroup("k", [row("A1"), row("B2", { approval: "REJECTED" })]);
    assert.equal(d.kind, "SINGLE");
  });

  it("groups by canonical email regardless of case/whitespace and skips unique emails", () => {
    const plan = planAll([row("A1", { email: "X@Example.com " }), row("B2", { email: "x@example.com" }), row("C3", { email: "solo@example.com" })]);
    assert.equal(plan.length, 1);
    assert.equal(plan[0].emailKey, "x@example.com");
  });
});

const url = process.env.TEST_DATABASE_URL;
const isLocal = !!url && /@(localhost|127\.0\.0\.1)[:/]/.test(url);

describe("reconcile script: dry-run, apply, rollback (PostgreSQL)", { skip: !isLocal }, () => {
  const schema = `reconcile_${randomUUID().replaceAll("-", "")}`;
  let db: PrismaClient;
  let env: NodeJS.ProcessEnv;
  const script = (...args: string[]) =>
    execFileSync(process.execPath, ["node_modules/tsx/dist/cli.mjs", "scripts/reconcile-duplicate-emails.ts", ...args], { env, encoding: "utf8", stdio: "pipe" });

  before(async () => {
    const u = new URL(url!);
    u.searchParams.set("schema", schema);
    env = { ...process.env, DATABASE_URL: u.toString(), DIRECT_URL: u.toString(), AUTH_SECRET: "reconcile-test" };
    execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--skip-generate"], { env, stdio: "pipe" });
    process.env.DATABASE_URL = u.toString();
    db = (await import("../lib/db")).prisma as unknown as PrismaClient;
    const mk = (publicId: string, email: string, extra: Record<string, unknown> = {}) =>
      db.applicant.create({
        data: {
          publicId, name: "Amina Tariq", accessCodeHash: "h", email, consulate: "Islamabad", approval: "APPROVED",
          history: { create: [{ visaStatus: "WAITING_LIST", note: `history of ${publicId}` }] }, ...extra,
        },
      });
    await mk("PK-ISB-10392", "dup@example.com", { university: "BTU Cottbus", waitingListDate: new Date("2026-03-01") });
    await mk("PK-ISB-10393", " DUP@example.com", { program: "MSc CS", createdAt: new Date(Date.now() + 1000) });
    await mk("PK-ISB-10400", "fam@example.com", { name: "Sister One" });
    await mk("PK-ISB-10401", "fam@example.com", { name: "Sister Two" });
    await mk("PK-ISB-10402", "solo@example.com");
  });
  after(async () => {
    await db.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    await db.$disconnect();
  });

  const snapshot = async () => (await db.applicant.findMany({ orderBy: { publicId: "asc" }, include: { history: true } })).map((a) => ({ ...a, updatedAt: 0 }));

  it("dry run reports the plan and changes nothing", async () => {
    const before = await snapshot();
    const out = script();
    assert.match(out, /DRY RUN/);
    assert.match(out, /"resolved": 1/);
    assert.match(out, /"flaggedForAdminReview": 1/);
    assert.deepEqual(await snapshot(), before);
  });

  it("apply refuses without an explicit backup acknowledgement", () => {
    assert.throws(() => script("--apply"), /i-have-a-backup/);
  });

  it("apply archives (never deletes), keeps the original ID, merges only empty fields, leaves conflicts untouched", async () => {
    const total = await db.applicant.count();
    const history = await db.statusEvent.count();
    const out = script("--apply", "--i-have-a-backup");
    const batch = /APPLIED batch ([0-9a-f-]{36})/.exec(out)![1];

    assert.equal(await db.applicant.count(), total, "no applicant row may be removed");
    assert.equal(await db.statusEvent.count(), history, "no history may be removed");
    const kept = await db.applicant.findUniqueOrThrow({ where: { publicId: "PK-ISB-10392" } });
    const archived = await db.applicant.findUniqueOrThrow({ where: { publicId: "PK-ISB-10393" } });
    assert.equal(kept.emailKey, "dup@example.com");
    assert.equal(kept.approval, "APPROVED");
    assert.equal(kept.program, "MSc CS", "empty field filled from the archived duplicate");
    assert.equal(kept.university, "BTU Cottbus", "existing value never overwritten");
    assert.equal(archived.approval, "REJECTED");
    assert.ok(archived.disabledAt);
    assert.equal(archived.emailKey, null);
    for (const id of ["PK-ISB-10400", "PK-ISB-10401"]) {
      const r = await db.applicant.findUniqueOrThrow({ where: { publicId: id } });
      assert.equal(r.approval, "APPROVED"); assert.equal(r.emailKey, null);
    }
    assert.equal((await db.applicant.findUniqueOrThrow({ where: { publicId: "PK-ISB-10402" } })).emailKey, "solo@example.com");
    assert.equal(await db.emailReconciliation.count({ where: { action: "FLAGGED" } }), 1);

    // Re-running is a no-op for resolved groups.
    assert.match(script(), /"resolved": 0/);

    // Rollback restores the archived entry and removes the merged value.
    script("--rollback", batch);
    const restored = await db.applicant.findUniqueOrThrow({ where: { publicId: "PK-ISB-10393" } });
    assert.equal(restored.approval, "APPROVED");
    assert.equal(restored.disabledAt, null);
    assert.equal((await db.applicant.findUniqueOrThrow({ where: { publicId: "PK-ISB-10392" } })).program, null);
    assert.equal(await db.applicant.count(), total);
  });
});
