import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { rateLimitPersistent } from "@/lib/rate-limit";
import { createAuthGrant } from "@/lib/auth/grants";
import { sendAdminLinkEmail } from "@/lib/auth/admin-mail";
import { getRequestIp, getRequestUserAgent, logAuthEvent } from "@/lib/auth/audit-log";
import { privateJson } from "@/lib/security/cache-policy";

const schema = z.object({ email: z.string().trim().email().max(254) });
const RESET_TTL_MIN = 30;

/** Always answers the same way so the endpoint cannot be used to discover administrator emails. */
export async function POST(req: NextRequest) {
  const ip = getRequestIp(req);
  const userAgent = getRequestUserAgent(req);
  const generic = privateJson({
    ok: true,
    message: "If an administrator account exists for that email, a reset link has been sent.",
  });

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return privateJson({ error: "Enter a valid email address." }, { status: 400 });
  const email = parsed.data.email.toLowerCase();

  const ipLimit = await rateLimitPersistent(`admin-forgot-ip:${ip}`, 10, 15 * 60_000);
  const emailLimit = await rateLimitPersistent(`admin-forgot-email:${email}`, 3, 15 * 60_000);
  if (!ipLimit.ok || !emailLimit.ok) {
    return privateJson(
      { error: "Too many reset requests. Please wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds ?? emailLimit.retryAfterSeconds ?? 60) } }
    );
  }

  const user = await prisma.adminUser.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true, email: true, name: true, disabledAt: true, emailVerifiedAt: true },
  });
  if (!user || user.disabledAt || !user.emailVerifiedAt) {
    await logAuthEvent({ eventType: "ADMIN_PASSWORD_RESET_REQUESTED", actorType: "GUEST", ip, userAgent, metadata: { known: false } });
    return generic;
  }

  // Only the newest link works: older unused ones are retired.
  await prisma.authGrant.updateMany({
    where: { adminUserId: user.id, purpose: "ADMIN_PASSWORD_RESET", consumedAt: null },
    data: { consumedAt: new Date() },
  });
  const grant = await createAuthGrant({
    purpose: "ADMIN_PASSWORD_RESET",
    email: user.email,
    subjectIds: [user.id],
    adminUserId: user.id,
    ttlMs: RESET_TTL_MIN * 60_000,
  });
  const sent = await sendAdminLinkEmail({
    to: user.email,
    name: user.name,
    kind: "reset-password",
    token: grant.rawToken,
    expiresMinutes: RESET_TTL_MIN,
  });
  await logAuthEvent({
    eventType: "ADMIN_PASSWORD_RESET_REQUESTED",
    actorType: "ADMIN",
    actorId: user.id,
    ip,
    userAgent,
    metadata: { known: true, emailSent: sent },
  });
  return generic;
}
