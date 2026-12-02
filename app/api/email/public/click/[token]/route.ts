import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyClick } from "@/lib/broadcast/config";

export const dynamic = "force-dynamic";

/**
 * Optional click tracking. The destination is carried inside an HMAC-signed token, so this can never act as an open redirect.
 * Security scanners and link previews also fetch these URLs, so counts are indicative and are not proof of human engagement.
 */
export async function GET(_req: NextRequest, { params }: { params: { token: string } }) {
  let v: ReturnType<typeof verifyClick> = null;
  try {
    v = verifyClick(params.token);
  } catch {
    v = null;
  }
  if (!v) return NextResponse.redirect(new URL("/", process.env.SITE_URL || "http://localhost:3000"), 302);
  try {
    const r = await prisma.emailCampaignRecipient.findUnique({ where: { id: v.recipientId }, select: { id: true, campaignId: true } });
    if (r) await prisma.emailDeliveryEvent.create({ data: { campaignId: r.campaignId, recipientId: r.id, type: "CLICKED", detail: new URL(v.url).hostname } });
  } catch {
    // Never block the visitor because analytics failed.
  }
  return NextResponse.redirect(v.url, { status: 302, headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
}
