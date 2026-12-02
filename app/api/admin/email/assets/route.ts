import { prisma } from "@/lib/db";
import { run, ok, fail } from "@/lib/broadcast/http";
import { audit } from "@/lib/broadcast/config";
import { deleteObject } from "@/lib/broadcast/objects";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return run(async () => {
    const u = new URL(req.url);
    const page = Math.max(1, Number(u.searchParams.get("page")) || 1);
    const size = 24;
    const [total, rows] = await Promise.all([prisma.emailAsset.count(), prisma.emailAsset.findMany({ orderBy: { createdAt: "desc" }, skip: (page - 1) * size, take: size })]);
    return ok({
      total, page, size,
      items: rows.map((a) => ({ id: a.id, url: (a.variants as any)?.email?.url ?? a.url, originalUrl: a.url, name: a.originalName, width: a.width, height: a.height, size: a.size, alt: a.alt, createdAt: a.createdAt })),
    });
  });
}

export async function DELETE(req: Request) {
  return run(async (session) => {
    const id = new URL(req.url).searchParams.get("id") || "";
    const a = await prisma.emailAsset.findUnique({ where: { id } });
    if (!a) return fail("Image not found.", 404);
    // Images already used in sent campaigns keep working: only unused library entries are removed by the admin, and sent content is a snapshot.
    await deleteObject(a.storageKey, "public").catch(() => undefined);
    const vk = (a.variants as any)?.email?.key;
    if (vk) await deleteObject(vk, "public").catch(() => undefined);
    await prisma.emailAsset.delete({ where: { id } });
    await audit(session.adminUserId, "asset.delete", "asset", id);
    return ok({ ok: true });
  });
}
