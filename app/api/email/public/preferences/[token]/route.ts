import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { limitOr429 } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/security/client-ip";
import { applyUnsubscribe } from "@/lib/broadcast/subscription";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "private, no-store" };

const mask = (e: string) => {
  const [n, d] = e.split("@");
  return `${n.slice(0, 2)}***@${d}`;
};

export async function GET(req: NextRequest, { params }: { params: { token: string } }) {
  const limited = await limitOr429(`email-pref:${getClientIp(req)}`, 60, 10 * 60_000, "Too many requests.");
  if (limited) return limited;
  const s = await prisma.emailSubscription.findUnique({ where: { token: params.token.slice(0, 128) }, select: { status: true, email: true, categories: true } });
  if (!s) return NextResponse.json({ error: "Invalid link." }, { status: 404, headers: NO_STORE });
  return NextResponse.json({ status: s.status, email: mask(s.email), categories: s.categories }, { headers: NO_STORE });
}

const schema = z.object({ action: z.enum(["unsubscribe", "resubscribe"]) });

/** The person themself can unsubscribe, or opt back in after unsubscribing. Bounce/complaint/manual suppressions can not be lifted here. */
export async function POST(req: NextRequest, { params }: { params: { token: string } }) {
  const limited = await limitOr429(`email-pref-post:${getClientIp(req)}`, 30, 10 * 60_000, "Too many requests.");
  if (limited) return limited;
  const body = schema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid request." }, { status: 400, headers: NO_STORE });
  if (body.data.action === "unsubscribe") {
    const ok = await applyUnsubscribe(params.token);
    return ok ? NextResponse.json({ ok: true, status: "UNSUBSCRIBED" }, { headers: NO_STORE }) : NextResponse.json({ error: "Invalid link." }, { status: 404, headers: NO_STORE });
  }
  const s = await prisma.emailSubscription.findUnique({ where: { token: params.token.slice(0, 128) } });
  if (!s) return NextResponse.json({ error: "Invalid link." }, { status: 404, headers: NO_STORE });
  const supp = await prisma.emailSuppression.findUnique({ where: { email: s.email } });
  if (supp && supp.reason !== "UNSUBSCRIBE") return NextResponse.json({ error: "This address can not be re-subscribed. Please contact us." }, { status: 409, headers: NO_STORE });
  if (supp) await prisma.emailSuppression.delete({ where: { email: s.email } });
  await prisma.emailSubscription.update({ where: { id: s.id }, data: { status: "SUBSCRIBED", consentAt: new Date(), consentSource: "preferences_page", unsubscribedAt: null } });
  return NextResponse.json({ ok: true, status: "SUBSCRIBED" }, { headers: NO_STORE });
}
