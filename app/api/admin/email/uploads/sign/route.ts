import { z } from "zod";
import { nanoid } from "nanoid";
import { prisma } from "@/lib/db";
import { run, ok, readJson, fail } from "@/lib/broadcast/http";
import { getLimits, signTicket } from "@/lib/broadcast/config";
import { createUploadTarget, IMAGE_TYPES, RESOURCE_TYPES, safeFileName } from "@/lib/broadcast/objects";
import { limitOr429 } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const schema = z.object({
  kind: z.enum(["image", "resource"]),
  fileName: z.string().trim().min(1).max(200),
  mime: z.string().max(120),
  size: z.number().int().positive(),
  visibility: z.enum(["public", "private"]).default("public"),
});

/** Step 1 of an upload: validates type/size/quota and returns a signed URL so the browser uploads directly to object storage. */
export async function POST(req: Request) {
  return run(async (session) => {
    const limited = await limitOr429(`broadcast-upload:${session.adminUserId}`, 60, 10 * 60_000, "Too many uploads. Wait a few minutes.");
    if (limited) return limited;
    const body = schema.parse(await readJson(req));
    const limits = await getLimits();
    const name = safeFileName(body.fileName);
    const ext = (name.split(".").pop() || "").toLowerCase();
    if (body.kind === "image") {
      if (!IMAGE_TYPES[body.mime]) return fail("Images must be JPEG, PNG, GIF or WebP.");
      if (body.size > limits.maxImageMb * 1024 * 1024) return fail(`Images can be at most ${limits.maxImageMb} MB.`);
    } else {
      const t = RESOURCE_TYPES[body.mime];
      if (!t || !t.ext.includes(ext)) return fail("This file type is not allowed. Use PDF, Word, Excel, PowerPoint, ZIP, TXT, Markdown or CSV.");
      if (body.size > limits.maxResourceMb * 1024 * 1024) return fail(`Resources can be at most ${limits.maxResourceMb} MB.`);
    }
    const [a, r] = await Promise.all([prisma.emailAsset.aggregate({ _sum: { size: true } }), prisma.emailResource.aggregate({ _sum: { size: true } })]);
    const used = (a._sum.size ?? 0) + (r._sum.size ?? 0);
    if (used + body.size > limits.maxStorageMb * 1024 * 1024) return fail("The storage limit for email assets has been reached.", 413);

    const vis = body.kind === "image" ? "public" : body.visibility;
    const month = new Date().toISOString().slice(0, 7);
    const base = name.replace(/\.[^.]+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "file";
    const key = `broadcast/${body.kind === "image" ? "images" : "resources"}/${month}/${nanoid(12)}-${base}.${ext || "bin"}`;
    const target = createUploadTarget(key, body.mime, vis, `/api/admin/email/uploads/local?key=${encodeURIComponent(key)}`);
    const ticket = signTicket({ key, mime: body.mime, size: body.size, kind: body.kind, visibility: vis, name, admin: session.adminUserId, exp: Date.now() + 15 * 60_000 });
    return ok({ target, ticket });
  });
}
