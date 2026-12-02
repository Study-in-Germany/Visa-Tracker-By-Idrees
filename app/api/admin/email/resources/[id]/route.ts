import { z } from "zod";
import { prisma } from "@/lib/db";
import { run, ok, readJson, fail } from "@/lib/broadcast/http";
import { audit } from "@/lib/broadcast/config";
import { deleteObject } from "@/lib/broadcast/objects";

export const dynamic = "force-dynamic";

const schema = z.object({ title: z.string().trim().min(1).max(160).optional(), description: z.string().max(600).nullable().optional(), category: z.string().max(60).nullable().optional(), thumbnailUrl: z.string().max(600).nullable().optional() });

/** Metadata only. The stored file bytes are immutable; to replace a file, upload a new resource. */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  return run(async (session) => {
    const body = schema.parse(await readJson(req));
    if (body.thumbnailUrl && !/^https:\/\//i.test(body.thumbnailUrl) && !body.thumbnailUrl.startsWith("/media/")) return fail("Thumbnail must be an HTTPS image URL.");
    const res = await prisma.emailResource.updateMany({ where: { id: params.id }, data: body });
    if (!res.count) return fail("Resource not found.", 404);
    await audit(session.adminUserId, "resource.update", "resource", params.id);
    return ok({ ok: true });
  });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  return run(async (session) => {
    const r = await prisma.emailResource.findUnique({ where: { id: params.id } });
    if (!r) return fail("Resource not found.", 404);
    await deleteObject(r.storageKey, r.visibility === "RESTRICTED" ? "private" : "public").catch(() => undefined);
    await prisma.emailResource.delete({ where: { id: r.id } });
    await audit(session.adminUserId, "resource.delete", "resource", r.id);
    return ok({ ok: true });
  });
}
