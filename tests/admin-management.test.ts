import test, { after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { NextRequest } from "next/server";
import { prisma } from "../lib/db";
import { createServerSession, revokeAllSessionsForSubject, validateServerSession } from "../lib/auth/session-store";
import { createAuthGrant } from "../lib/auth/grants";
import { canManageAdmins } from "../lib/auth/admin-accounts";
import {
  AdminManagementError,
  applyAdminAction,
  createAdmin,
  removeAdmin,
  toAdminDto,
  wouldLeaveNoActiveSuper,
  adminDtoSelect,
} from "../lib/auth/admin-management";
import { passwordProblem } from "../lib/password";
import { classifyRoute } from "../lib/auth/route-policy";
import { POST as loginRoute } from "../app/api/admin/login/route";
import { POST as resetRoute } from "../app/api/admin/password/reset/route";
import { POST as verifyEmailRoute } from "../app/api/admin/verify-email/route";

process.env.AUTH_SECRET = process.env.AUTH_SECRET || "test-secret-key-for-unit-tests-only-1234";
// Never let a test send real mail.
for (const k of ["GMAIL_USER", "GMAIL_APP_PASSWORD", "SMTP_USER", "SMTP_PASS", "SMTP_HOST"]) process.env[k] = "";

const PW = "Tr1cky-Lantern-Quartz#4821";
const PW2 = "Velvet-Ocean-Maple#7390x";
const suffix = randomBytes(4).toString("hex");
const createdIds: string[] = [];
const email = (tag: string) => `adm-${tag}-${suffix}@example.com`;

async function mkAdmin(tag: string, over: Record<string, unknown> = {}) {
  const u = await prisma.adminUser.create({
    data: {
      email: email(tag),
      name: `Test ${tag}`,
      passwordHash: await bcrypt.hash(PW, 4),
      role: "ADMIN",
      emailVerifiedAt: new Date(),
      ...over,
    },
  });
  createdIds.push(u.id);
  return u;
}

const actorOf = (u: { id: string; email: string; role: string; permissions: string[] }) => ({
  adminUserId: u.id,
  email: u.email,
  role: u.role,
  permissions: u.permissions,
});

function post(handler: (r: NextRequest) => Promise<Response>, url: string, body: unknown) {
  return handler(
    new NextRequest(`http://localhost${url}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` },
      body: JSON.stringify(body),
    })
  );
}
const login = (e: string, p: string, extra: Record<string, unknown> = {}) => post(loginRoute, "/api/admin/login", { email: e, password: p, ...extra });
const cookieOf = (res: Response) => /vt_admin_session=([a-f0-9]{64})/.exec(res.headers.get("set-cookie") || "")?.[1];

function withEnv<T>(vars: Record<string, string | undefined>, fn: () => Promise<T>): Promise<T> {
  const prev: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(vars)) {
    prev[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  return fn().finally(() => {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
}

after(async () => {
  await prisma.authAuditLog.deleteMany({ where: { OR: [{ actorId: { in: createdIds } }, { targetId: { in: createdIds } }] } }).catch(() => {});
  await prisma.authGrant.deleteMany({ where: { email: { contains: `-${suffix}@` } } }).catch(() => {});
  await prisma.adminUser.deleteMany({ where: { email: { contains: `-${suffix}@` } } }).catch(() => {});
  await prisma.$disconnect();
});

test("Login: password goes straight to a working session", async () => {
  await withEnv({}, async () => {
    const u = await mkAdmin("plain");
    const res = await login(u.email, PW, { rememberMe: true });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    const token = cookieOf(res);
    assert.ok(token);
    assert.match(res.headers.get("set-cookie")!, /HttpOnly/i);
    assert.match(res.headers.get("set-cookie")!, /Max-Age=/i, "remember me => persistent cookie");
    const session = await validateServerSession(token, "ADMIN", { touch: false });
    assert.equal(session?.adminUserId, u.id);
    const fresh = await prisma.adminUser.findUnique({ where: { id: u.id } });
    assert.ok(fresh?.lastLoginAt);

    const noRemember = await login(u.email, PW);
    assert.doesNotMatch(noRemember.headers.get("set-cookie")!, /Max-Age=/i, "no remember me => session cookie");
  });
});

test("Invalid credentials are rejected without revealing which part was wrong", async () => {
  await withEnv({}, async () => {
    const u = await mkAdmin("badpw");
    const wrong = await login(u.email, "Not-The-Password-1!");
    const unknown = await login(`nobody-${suffix}@example.com`, PW);
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.deepEqual(await wrong.json(), await unknown.json());
    assert.equal(cookieOf(wrong), undefined);
  });
});

test("Login is rate limited per account", async () => {
  await withEnv({}, async () => {
    const e = `ratelimit-${suffix}@example.com`;
    const statuses: number[] = [];
    for (let i = 0; i < 10; i++) statuses.push((await login(e, "Wrong-Password-1!")).status);
    assert.ok(statuses.includes(429), `expected a 429 in ${statuses.join(",")}`);
  });
});

test("A super administrator creates administrators with any email provider, who can then sign in", async () => {
  await withEnv({}, async () => {
    const boss = await mkAdmin("boss", { role: "SUPER_ADMIN" });
    const providers = ["gmail.com", "outlook.com", "yahoo.com", `custom-${suffix}.example.org`];
    for (const [i, domain] of providers.entries()) {
      const addr = `new${i}-${suffix}@${domain}`;
      const { admin } = await createAdmin(actorOf(boss), {
        name: `New Admin ${i}`,
        email: addr.toUpperCase(),
        password: PW2,
        confirmPassword: PW2,
        role: "ADMIN",
        status: "ACTIVE",
        mustChangePassword: false,
        currentPassword: PW,
      });
      createdIds.push(admin.id);
      assert.equal(admin.email, addr.toLowerCase());
      assert.equal(admin.status, "ACTIVE");
      const res = await login(addr, PW2);
      assert.equal(res.status, 200, `${domain} admin can sign in`);
      assert.ok(cookieOf(res));
    }
  });
});

test("Account creation validation: duplicates, mismatch, weak password, bad re-authentication", async () => {
  const boss = await mkAdmin("val", { role: "SUPER_ADMIN" });
  const base = { name: "Dup", email: `dup-${suffix}@example.com`, password: PW2, confirmPassword: PW2, role: "ADMIN", currentPassword: PW };
  const first = await createAdmin(actorOf(boss), base);
  createdIds.push(first.admin.id);

  const expectFail = async (over: Record<string, unknown>, status: number) =>
    assert.rejects(
      () => createAdmin(actorOf(boss), { ...base, ...over }),
      (e: unknown) => e instanceof AdminManagementError && e.status === status
    );
  await expectFail({}, 409); // exact duplicate
  await expectFail({ email: base.email.toUpperCase() }, 409); // case-insensitive duplicate
  await expectFail({ email: `x-${suffix}@example.com`, confirmPassword: "Different-One-9999#a" }, 400);
  await expectFail({ email: `y-${suffix}@example.com`, password: "password", confirmPassword: "password" }, 400);
  await expectFail({ email: `z-${suffix}@example.com`, currentPassword: "Wrong-Password-1!" }, 403);
  await expectFail({ email: `w-${suffix}@example.com`, currentPassword: undefined }, 400);
  await expectFail({ email: "not-an-email" }, 400);
});

test("Role-based access: only managers may create, delegated managers cannot touch or create super admins", async () => {
  const plain = await mkAdmin("plain-role");
  const delegated = await mkAdmin("delegated", { permissions: ["admins.manage"] });
  const boss = await mkAdmin("boss-role", { role: "SUPER_ADMIN" });
  assert.equal(canManageAdmins(plain), false);
  assert.equal(canManageAdmins(delegated), true);

  const input = (tag: string, role = "ADMIN") => ({
    name: tag, email: `${tag}-${suffix}@example.com`, password: PW2, confirmPassword: PW2, role, currentPassword: PW,
  });
  await assert.rejects(() => createAdmin(actorOf(plain), input("p1")), (e: any) => e.status === 403);
  await assert.rejects(() => createAdmin(actorOf(delegated), input("d-super", "SUPER_ADMIN")), (e: any) => e.status === 403);
  await assert.rejects(
    () => createAdmin(actorOf(delegated), { ...input("d-perm"), canManageAdmins: true }),
    (e: any) => e.status === 403
  );
  const ok = await createAdmin(actorOf(delegated), input("d-ok"));
  createdIds.push(ok.admin.id);

  // delegated manager cannot act on a super administrator
  for (const body of [{ action: "suspend" }, { action: "reset_password", newPassword: PW2 }, { action: "change_role", role: "ADMIN" }]) {
    await assert.rejects(
      () => applyAdminAction(actorOf(delegated), boss.id, { ...body, currentPassword: PW }),
      (e: any) => e.status === 403
    );
  }
  await assert.rejects(() => removeAdmin(actorOf(delegated), boss.id, PW), (e: any) => e.status === 403);
  // a plain administrator cannot manage anyone at all
  await assert.rejects(() => applyAdminAction(actorOf(plain), delegated.id, { action: "suspend", currentPassword: PW }), (e: any) => e.status === 403);
});

test("Applicant sessions can never be used as administrator sessions", async () => {
  const applicant = await prisma.applicant.create({
    data: { publicId: `ADM-${suffix.toUpperCase()}`, accessCodeHash: await bcrypt.hash("X-CODE-1234", 4), name: "Applicant", email: `app-${suffix}@example.com`, consulate: "Islamabad", approval: "PENDING_REVIEW" },
  });
  try {
    const s = await createServerSession({ subjectType: "APPLICANT", applicantId: applicant.id, authMethod: "access_code" });
    assert.equal(await validateServerSession(s.rawToken, "ADMIN", { touch: false }), null);
    assert.ok(await validateServerSession(s.rawToken, "APPLICANT", { touch: false }));
  } finally {
    await prisma.applicant.delete({ where: { id: applicant.id } }).catch(() => {});
  }
});

test("Suspended administrators cannot sign in and lose their sessions; activation restores access", async () => {
  await withEnv({}, async () => {
    const boss = await mkAdmin("boss-susp", { role: "SUPER_ADMIN" });
    const target = await mkAdmin("target-susp");
    const sess = cookieOf(await login(target.email, PW))!;
    assert.ok(await validateServerSession(sess, "ADMIN", { touch: false }));

    await applyAdminAction(actorOf(boss), target.id, { action: "suspend", currentPassword: PW });
    assert.equal(await validateServerSession(sess, "ADMIN", { touch: false }), null, "existing session revoked");
    assert.equal((await login(target.email, PW)).status, 401);

    await applyAdminAction(actorOf(boss), target.id, { action: "activate", currentPassword: PW });
    assert.equal((await login(target.email, PW)).status, 200);
  });
});

test("Reset password by an administrator: temporary password, forced change, sessions revoked", async () => {
  await withEnv({}, async () => {
    const boss = await mkAdmin("boss-reset", { role: "SUPER_ADMIN" });
    const target = await mkAdmin("target-reset");
    const old = cookieOf(await login(target.email, PW))!;

    await assert.rejects(
      () => applyAdminAction(actorOf(boss), target.id, { action: "reset_password", newPassword: "weak", currentPassword: PW }),
      (e: any) => e.status === 400
    );
    await applyAdminAction(actorOf(boss), target.id, { action: "reset_password", newPassword: PW2, currentPassword: PW });
    assert.equal(await validateServerSession(old, "ADMIN", { touch: false }), null);
    assert.equal((await login(target.email, PW)).status, 401);
    const res = await login(target.email, PW2);
    assert.equal(res.status, 200);
    const session = await validateServerSession(cookieOf(res), "ADMIN", { touch: false });
    assert.equal(session?.mustChangePassword, true);
  });
});

test("Self-protection and last super administrator guard", async () => {
  const boss = await mkAdmin("boss-self", { role: "SUPER_ADMIN" });
  for (const body of [{ action: "suspend" }, { action: "change_role", role: "ADMIN" }]) {
    await assert.rejects(() => applyAdminAction(actorOf(boss), boss.id, { ...body, currentPassword: PW }), (e: any) => e.status === 400);
  }
  await assert.rejects(() => removeAdmin(actorOf(boss), boss.id, PW), (e: any) => e.status === 400);

  const fakeTx = (others: number) => ({ adminUser: { count: async () => others } }) as any;
  assert.equal(await wouldLeaveNoActiveSuper(fakeTx(0), "x"), true);
  assert.equal(await wouldLeaveNoActiveSuper(fakeTx(1), "x"), false);

  // The guard counts only ACTIVE, verified super admins: a suspended one does not count.
  const a = await mkAdmin("sup-a", { role: "SUPER_ADMIN" });
  await mkAdmin("sup-b", { role: "SUPER_ADMIN", disabledAt: new Date() });
  const exclusive = await prisma.adminUser.count({ where: { role: "SUPER_ADMIN", disabledAt: null, emailVerifiedAt: { not: null }, id: { not: a.id } } });
  assert.equal(await wouldLeaveNoActiveSuper(prisma, a.id), exclusive === 0);
});

test("Removal deletes the account and its sessions; DTOs never expose secrets", async () => {
  await withEnv({}, async () => {
    const boss = await mkAdmin("boss-rm", { role: "SUPER_ADMIN" });
    const target = await mkAdmin("target-rm");
    const sess = cookieOf(await login(target.email, PW))!;
    await assert.rejects(() => removeAdmin(actorOf(boss), target.id, "Wrong-Password-1!"), (e: any) => e.status === 403);
    await removeAdmin(actorOf(boss), target.id, PW);
    assert.equal(await prisma.adminUser.findUnique({ where: { id: target.id } }), null);
    assert.equal(await validateServerSession(sess, "ADMIN", { touch: false }), null);

    const row = await prisma.adminUser.findUnique({ where: { id: boss.id }, select: adminDtoSelect });
    const json = JSON.stringify(toAdminDto(row!, boss.id));
    assert.doesNotMatch(json, /passwordHash|\$2[aby]\$|passwordHash2/);
  });
});

test("Administrative actions are audited without sensitive values", async () => {
  const boss = await mkAdmin("boss-audit", { role: "SUPER_ADMIN" });
  const { admin } = await createAdmin(actorOf(boss), {
    name: "Audited", email: `audited-${suffix}@example.com`, password: PW2, confirmPassword: PW2, role: "ADMIN", currentPassword: PW,
  });
  createdIds.push(admin.id);
  const log = await prisma.authAuditLog.findFirst({ where: { eventType: "ADMIN_ACCOUNT_CREATED", targetId: admin.id } });
  assert.ok(log);
  assert.equal(log!.actorId, boss.id);
  assert.doesNotMatch(JSON.stringify(log), new RegExp(PW2.replace(/[#$]/g, ".")));
});

test("Email verification gates new accounts when required", async () => {
  await withEnv({ ADMIN_REQUIRE_EMAIL_VERIFICATION: "true" }, async () => {
    const boss = await mkAdmin("boss-ver", { role: "SUPER_ADMIN" });
    const addr = `pending-${suffix}@example.com`;
    const { admin, verificationEmailSent } = await createAdmin(actorOf(boss), {
      name: "Pending", email: addr, password: PW2, confirmPassword: PW2, role: "ADMIN", currentPassword: PW,
    });
    createdIds.push(admin.id);
    assert.equal(admin.status, "PENDING_VERIFICATION");
    assert.equal(verificationEmailSent, false, "no SMTP in tests");

    const blocked = await login(addr, PW2);
    assert.equal(blocked.status, 403);
    assert.equal(cookieOf(blocked), undefined);

    // Use a link we mint ourselves (the real token only ever travels by email).
    const grant = await createAuthGrant({ purpose: "ADMIN_EMAIL_VERIFY", email: addr, subjectIds: [admin.id], adminUserId: admin.id, ttlMs: 60_000 });
    const [v1, v2] = await Promise.all([
      post(verifyEmailRoute, "/api/admin/verify-email", { token: grant.rawToken }),
      post(verifyEmailRoute, "/api/admin/verify-email", { token: grant.rawToken }),
    ]);
    assert.deepEqual([v1.status, v2.status].sort(), [200, 400], "single use");
    assert.equal((await login(addr, PW2)).status, 200);
  });
});

test("Self-service password reset: single-use, expiring, and weak passwords do not burn the link", async () => {
  await withEnv({}, async () => {
    const u = await mkAdmin("reset-link");
    const sess = cookieOf(await login(u.email, PW))!;
    const mint = (ttlMs = 60_000) => createAuthGrant({ purpose: "ADMIN_PASSWORD_RESET", email: u.email, subjectIds: [u.id], adminUserId: u.id, ttlMs });

    const g = await mint();
    assert.equal((await post(resetRoute, "/api/admin/password/reset", { token: g.rawToken, newPassword: "weak" })).status, 400);
    const ok = await post(resetRoute, "/api/admin/password/reset", { token: g.rawToken, newPassword: PW2 });
    assert.equal(ok.status, 200, "token still usable after a rejected weak password");
    assert.equal((await post(resetRoute, "/api/admin/password/reset", { token: g.rawToken, newPassword: PW2 })).status, 400, "replay rejected");
    assert.equal(await validateServerSession(sess, "ADMIN", { touch: false }), null, "sessions revoked");
    assert.equal((await login(u.email, PW)).status, 401);
    assert.equal((await login(u.email, PW2)).status, 200);

    const expired = await mint(-1000);
    assert.equal((await post(resetRoute, "/api/admin/password/reset", { token: expired.rawToken, newPassword: PW })).status, 400);
    const wrongPurpose = await createAuthGrant({ purpose: "ADMIN_EMAIL_VERIFY", email: u.email, subjectIds: [u.id], adminUserId: u.id, ttlMs: 60_000 });
    assert.equal((await post(resetRoute, "/api/admin/password/reset", { token: wrongPurpose.rawToken, newPassword: PW })).status, 400);
  });
});

test("Logout-style revocation invalidates every admin session", async () => {
  const u = await mkAdmin("revoke");
  const a = await createServerSession({ subjectType: "ADMIN", adminUserId: u.id, authMethod: "password" });
  const b = await createServerSession({ subjectType: "ADMIN", adminUserId: u.id, authMethod: "password" });
  assert.ok(await validateServerSession(a.rawToken, "ADMIN", { touch: false }));
  await revokeAllSessionsForSubject("ADMIN", u.id, "TEST");
  assert.equal(await validateServerSession(a.rawToken, "ADMIN", { touch: false }), null);
  assert.equal(await validateServerSession(b.rawToken, "ADMIN", { touch: false }), null);
});

test("Route policy: new admin auth pages are public, everything else under /admin stays protected", () => {
  for (const p of ["/admin/login", "/admin/forgot-password", "/admin/reset-password", "/admin/verify-email"]) {
    assert.equal(classifyRoute(p), "AUTH_FLOW", p);
  }
  for (const p of ["/admin", "/admin/settings", "/admin/change-password", "/api/admin/administrators", "/api/admin/me"]) {
    assert.equal(classifyRoute(p), "ADMIN_PROTECTED", p);
  }
});
