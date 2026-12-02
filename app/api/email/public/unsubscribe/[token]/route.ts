import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { limitOr429 } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/security/client-ip";
import { applyUnsubscribe } from "@/lib/broadcast/subscription";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };

/**
 * RFC 8058 one-click unsubscribe target. POST needs no authentication or cookies: possession of the unguessable token is the credential.
 * GET deliberately changes nothing, so link scanners and previews can not unsubscribe people by accident.
 */
export async function POST(req: NextRequest, { params }: { params: { token: string } }) {
  const limited = await limitOr429(`email-unsub:${getClientIp(req)}`, 60, 10 * 60_000, "Too many requests.");
  if (limited) return limited;
  const ok = await applyUnsubscribe(params.token);
  return ok ? NextResponse.json({ ok: true }, { headers: NO_STORE }) : NextResponse.json({ error: "Invalid unsubscribe link." }, { status: 404, headers: NO_STORE });
}

export async function GET(req: NextRequest, { params }: { params: { token: string } }) {
  const limited = await limitOr429(`email-unsub-get:${getClientIp(req)}`, 60, 10 * 60_000, "Too many requests.");
  if (limited) return limited;
  const sub = await prisma.emailSubscription.findUnique({ where: { token: params.token.slice(0, 128) }, select: { status: true, email: true } });
  if (!sub) return NextResponse.json({ error: "Invalid unsubscribe link." }, { status: 404, headers: NO_STORE });
  const [name, domain] = sub.email.split("@");
  return NextResponse.json({ status: sub.status, email: `${name.slice(0, 2)}***@${domain}` }, { headers: NO_STORE });
}
