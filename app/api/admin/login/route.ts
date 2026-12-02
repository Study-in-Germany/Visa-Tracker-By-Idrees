import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  createAdminSession,
  revokeServerSessionByToken,
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "@/lib/auth";
import { rateLimitPersistent } from "@/lib/rate-limit";
import { getRequestIp, getRequestUserAgent, logAuthEvent } from "@/lib/auth/audit-log";
import { privateJson } from "@/lib/security/cache-policy";

const DUMMY_BCRYPT_HASH = "$2a$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW";

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(200),
  rememberMe: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const ip = getRequestIp(req);
  const userAgent = getRequestUserAgent(req);

  const ipLimit = await rateLimitPersistent(`admin-login-ip:${ip}`, 15, 10 * 60_000);
  if (!ipLimit.ok) {
    await logAuthEvent({
      eventType: "ADMIN_LOGIN_RATE_LIMITED",
      actorType: "GUEST",
      ip,
      userAgent,
      metadata: { scope: "ip" },
    });
    return privateJson(
      { error: "Too many sign-in attempts. Please wait a few minutes and try again." },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds ?? 60) } }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return privateJson({ error: "Invalid input" }, { status: 400 });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const password = parsed.data.password;
  const rememberMe = parsed.data.rememberMe === true;

  const emailLimit = await rateLimitPersistent(`admin-login-email:${email}`, 8, 10 * 60_000);
  if (!emailLimit.ok) {
    await logAuthEvent({
      eventType: "ADMIN_LOGIN_RATE_LIMITED",
      actorType: "GUEST",
      ip,
      userAgent,
      metadata: { scope: "email", email },
    });
    return privateJson(
      { error: "Too many sign-in attempts for this account. Try again later." },
      { status: 429, headers: { "Retry-After": String(emailLimit.retryAfterSeconds ?? 60) } }
    );
  }

  const user = await prisma.adminUser.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: {
      id: true,
      email: true,
      passwordHash: true,
      disabledAt: true,
      emailVerifiedAt: true,
    },
  });

  if (!user || user.disabledAt) {
    await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
    await logAuthEvent({
      eventType: "ADMIN_LOGIN_FAILED",
      actorType: "GUEST",
      ip,
      userAgent,
      metadata: { email, reason: user?.disabledAt ? "disabled" : "not_found" },
    });
    return privateJson({ error: "Invalid credentials" }, { status: 401 });
  }

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    await logAuthEvent({
      eventType: "ADMIN_LOGIN_FAILED",
      actorType: "ADMIN",
      actorId: user.id,
      ip,
      userAgent,
      metadata: { email: user.email, reason: "wrong_password" },
    });
    return privateJson({ error: "Invalid credentials" }, { status: 401 });
  }

  if (!user.emailVerifiedAt) {
    await logAuthEvent({
      eventType: "ADMIN_LOGIN_FAILED",
      actorType: "ADMIN",
      actorId: user.id,
      ip,
      userAgent,
      metadata: { reason: "email_unverified" },
    });
    return privateJson(
      { error: "Verify your email address before signing in. Check your inbox for the verification link." },
      { status: 403 }
    );
  }

  const priorToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (priorToken) await revokeServerSessionByToken(priorToken, "SESSION_ROTATED").catch(() => {});

  const { rawToken, sessionId } = await createAdminSession({
    adminUserId: user.id,
    authMethod: "password",
    amr: ["pwd"],
    ip,
    userAgent,
  });
  await prisma.adminUser.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await logAuthEvent({
    eventType: "ADMIN_LOGIN_SUCCESS",
    actorType: "ADMIN",
    actorId: user.id,
    ip,
    userAgent,
    metadata: { sessionId, authMethod: "password" },
  });

  const res = privateJson({ ok: true });
  const opts = sessionCookieOptions({ persistent: rememberMe });
  res.cookies.set(opts.name, rawToken, opts);
  return res;
}
