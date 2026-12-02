import { NextRequest, NextResponse } from "next/server";
import { Readable } from "node:stream";
import { prisma } from "@/lib/db";
import { getAdminSession, getApplicantSession } from "@/lib/auth/authorization";
import { limitOr429 } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/security/client-ip";
import { createDownloadUrl, localReadStream, usingLocalStorage } from "@/lib/broadcast/objects";

export const dynamic = "force-dynamic";

/**
 * Sends the visitor to the original file in object storage via a short-lived presigned URL, so the file bytes never pass through this server.
 * Public resources need no account. Restricted resources require a server-validated session.
 */
export async function GET(req: NextRequest, { params }: { params: { slug: string } }) {
  const limited = await limitOr429(`resource-dl:${getClientIp(req)}`, 40, 10 * 60_000, "Too many downloads. Please try again shortly.");
  if (limited) return limited;
  const r = await prisma.emailResource.findUnique({ where: { slug: params.slug.slice(0, 120) } });
  if (!r) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (r.visibility === "RESTRICTED") {
    const [admin, applicant] = await Promise.all([getAdminSession({ touch: false }), getApplicantSession({ touch: false })]);
    if (!admin && !applicant) return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(`/resources/${r.slug}`)}`, req.url), 302);
  }
  const vis = r.visibility === "RESTRICTED" ? "private" : "public";
  prisma.emailResource.update({ where: { id: r.id }, data: { downloadCount: { increment: 1 } } }).catch(() => undefined);

  if (usingLocalStorage()) {
    const stream = localReadStream(r.storageKey);
    if (!stream) return NextResponse.json({ error: "File missing" }, { status: 404 });
    return new NextResponse(Readable.toWeb(stream) as ReadableStream, {
      headers: {
        "Content-Type": r.mime, "Content-Length": String(r.size), "Cache-Control": "private, no-store",
        "Content-Disposition": `attachment; filename="${r.originalName.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "")}"; filename*=UTF-8''${encodeURIComponent(r.originalName)}`,
      },
    });
  }
  const url = createDownloadUrl(r.storageKey, vis, r.originalName, r.mime, 300);
  return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "private, no-store" } });
}
