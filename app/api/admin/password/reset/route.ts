import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { rateLimitPersistent } from "@/lib/rate-limit";
import { consumeAuthGrant, peekAuthGrant } from "@/lib/auth/grants";
import { hashAdminPassword } from "@/lib/auth/admin-accounts";
import { revokeAllSessionsForSubject } from "@/lib/auth/session-store";
import { getRequestIp, getRequestUserAgent, logAuthEvent } from "@/lib/auth/audit-log";
import { adminPasswordProblem } from "@/lib/auth/password-check";
import { privateJson } from "@/lib/security/cache-policy";

const schema = z.object({
  token: z.string().min(10).max(200),
  newPassword: z.string().min(1).max(200),
});

export async function POST(req: NextRequest) {
  const ip = getRequestIp(req);
  const userAgent = getRequestUserAgent(req);

  const limit = await rateLimitPersistent(`admin-reset-ip:${ip}`, 20, 15 * 60_000);
  if (!limit.ok) {
    return privateJson(
      { error: "Too many attempts. Please wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds ?? 60) } }
    );
  }

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return privateJson({ error: "Invalid input" }, { status: 400 });

  const expired = privateJson({ error: "This reset link is invalid or has expired. Request a new one." }, { status: 400 });
  const grant = await peekAuthGrant(parsed.data.token, "ADMIN_PASSWORD_RESET");
  if (!grant || !grant.adminUserId) return expired;

  // Validate before consuming so a weak password does not burn the single-use link.
  const problem = await adminPasswordProblem(parsed.data.newPassword, grant.email);
  if (problem) return privateJson({ error: `Password ${problem}.` }, { status: 400 });

  const consumed = await consumeAuthGrant(parsed.data.token, "ADMIN_PASSWORD_RESET");
  if (!consumed || !consumed.adminUserId) return expired;

  const user = await prisma.adminUser.findUnique({
    where: { id: consumed.adminUserId },
    select: { id: true, disabledAt: true },
  });
  if (!user || user.disabledAt) return expired;

  await prisma.adminUser.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashAdminPassword(parsed.data.newPassword),
      tokenVersion: { increment: 1 },
      mustChangePassword: false,
      // Proving mailbox control also verifies the address.
      emailVerifiedAt: new Date(),
    },
  });
  await revokeAllSessionsForSubject("ADMIN", user.id, "PASSWORD_RESET");
  await logAuthEvent({ eventType: "ADMIN_PASSWORD_RESET_COMPLETED", actorType: "ADMIN", actorId: user.id, ip, userAgent });

  return privateJson({ ok: true });
}
