import { prisma } from "@/lib/db";
import { run, ok } from "@/lib/broadcast/http";
import { siteUrl } from "@/lib/broadcast/config";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return run(async () => {
    const u = new URL(req.url);
    const page = Math.max(1, Number(u.searchParams.get("page")) || 1);
    const size = 20;
    const q = (u.searchParams.get("q") || "").trim().slice(0, 80);
    const where: any = q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { originalName: { contains: q, mode: "insensitive" } }] } : {};
    const [total, rows] = await Promise.all([
      prisma.emailResource.count({ where }),
      prisma.emailResource.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * size, take: size, select: { id: true, slug: true, title: true, description: true, category: true, originalName: true, mime: true, size: true, sha256: true, thumbnailUrl: true, visibility: true, downloadCount: true, createdAt: true, updatedAt: true, uploadedBy: true } }),
    ]);
    const admins = await prisma.adminUser.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.uploadedBy).filter(Boolean) as string[])] } }, select: { id: true, email: true } });
    const am = new Map(admins.map((a) => [a.id, a.email]));
    return ok({ total, page, size, items: rows.map((r) => ({ ...r, uploadedByEmail: r.uploadedBy ? am.get(r.uploadedBy) ?? null : null, pageUrl: `${siteUrl()}/resources/${r.slug}` })) });
  });
}
