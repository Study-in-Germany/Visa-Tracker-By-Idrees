import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { rateLimitPersistent } from "@/lib/rate-limit";
import { consumeAuthGrant } from "@/lib/auth/grants";
import { getRequestIp, getRequestUserAgent, logAuthEvent } from "@/lib/auth/audit-log";
import { privateJson } from "@/lib/security/cache-policy";

const schema = z.object({ token: z.string().min(10).max(200) });

export async function POST(req: NextRequest) {
  const ip = getRequestIp(req);
  const limit = await rateLimitPersistent(`admin-verify-ip:${ip}`, 20, 15 * 60_000);
  if (!limit.ok) {
    return privateJson({ error: "Too many attempts. Please wait a few minutes." }, { status: 429 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return privateJson({ error: "Invalid input" }, { status: 400 });

  const grant = await consumeAuthGrant(parsed.data.token, "ADMIN_EMAIL_VERIFY");
  if (!grant || !grant.adminUserId) {
    return privateJson({ error: "This verification link is invalid or has expired." }, { status: 400 });
  }
  // Only verify the address the link was issued for (it may have changed since).
  const res = await prisma.adminUser.updateMany({
    where: { id: grant.adminUserId, email: grant.email, emailVerifiedAt: null },
    data: { emailVerifiedAt: new Date() },
  });
  await logAuthEvent({
    eventType: "ADMIN_EMAIL_VERIFIED",
    actorType: "ADMIN",
    actorId: grant.adminUserId,
    ip,
    userAgent: getRequestUserAgent(req),
    metadata: { changed: res.count > 0 },
  });
  return privateJson({ ok: true });
}
