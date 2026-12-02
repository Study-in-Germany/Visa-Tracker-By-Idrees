import { z } from "zod";
import sharp from "sharp";
import { nanoid } from "nanoid";
import { prisma } from "@/lib/db";
import { run, ok, readJson, fail } from "@/lib/broadcast/http";
import { audit, getLimits, verifyTicket } from "@/lib/broadcast/config";
import { contentMatchesType, deleteObject, inspectObject, publicUrl, putObject, readObject } from "@/lib/broadcast/objects";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const schema = z.object({
  ticket: z.string().max(2000),
  // image
  alt: z.string().max(300).optional(),
  // resource
  title: z.string().trim().max(160).optional(),
  description: z.string().max(600).optional(),
  category: z.string().max(60).optional(),
  slug: z.string().max(80).optional(),
  thumbnailUrl: z.string().max(600).optional(),
});

function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
}

/**
 * Step 2 of an upload: verifies the object that landed in storage (size, signature bytes, SHA-256 computed by streaming),
 * then records metadata. Originals are never modified. Images additionally get a separate email-sized variant.
 */
export async function POST(req: Request) {
  return run(async (session) => {
    const body = schema.parse(await readJson(req));
    const t = verifyTicket(body.ticket, session.adminUserId);
    if (!t) return fail("This upload expired. Please try again.", 400);
    const limits = await getLimits();
    const max = (t.kind === "image" ? limits.maxImageMb : limits.maxResourceMb) * 1024 * 1024;

    let info;
    try {
      info = await inspectObject(t.key, t.visibility, max);
    } catch (e) {
      await deleteObject(t.key, t.visibility).catch(() => undefined);
      return fail(e instanceof Error ? e.message : "The upload could not be verified.", 422);
    }
    if (info.size !== t.size || !contentMatchesType(t.mime, info.head)) {
      await deleteObject(t.key, t.visibility).catch(() => undefined);
      return fail("The uploaded file does not match its declared type or size, so it was rejected.", 422);
    }

    if (t.kind === "image") {
      let width: number | null = null, height: number | null = null;
      let variants: Record<string, unknown> | undefined;
      try {
        const buf = await readObject(t.key, "public", max);
        const meta = await sharp(buf, { limitInputPixels: 80_000_000 }).metadata();
        width = meta.width ?? null;
        height = meta.height ?? null;
        const needsVariant = !!width && t.mime !== "image/gif" && (width > 1200 || t.mime === "image/webp");
        if (needsVariant) {
          // Email variant: at most 1200px wide (2x of the 600px column) so it stays sharp on high-density phones. Original is untouched.
          const usePng = t.mime === "image/png" || (t.mime === "image/webp" && meta.hasAlpha);
          const out = usePng
            ? await sharp(buf).rotate().resize({ width: 1200, withoutEnlargement: true }).png({ compressionLevel: 9 }).toBuffer({ resolveWithObject: true })
            : await sharp(buf).rotate().resize({ width: 1200, withoutEnlargement: true }).jpeg({ quality: 90, chromaSubsampling: "4:4:4" }).toBuffer({ resolveWithObject: true });
          const vkey = t.key.replace(/\.[^.]+$/, "") + `-email.${usePng ? "png" : "jpg"}`;
          await putObject(vkey, out.data, usePng ? "image/png" : "image/jpeg", "public");
          variants = { email: { url: publicUrl(vkey), width: out.info.width, height: out.info.height, key: vkey } };
        }
      } catch {
        await deleteObject(t.key, "public").catch(() => undefined);
        return fail("This image could not be processed. Try exporting it as JPEG or PNG.", 422);
      }
      const asset = await prisma.emailAsset.create({
        data: { storageKey: t.key, url: publicUrl(t.key), originalName: t.name, mime: t.mime, size: info.size, width, height, sha256: info.sha256, alt: body.alt || null, variants: variants as any, uploadedBy: session.adminUserId },
      });
      await audit(session.adminUserId, "asset.upload", "asset", asset.id, { size: info.size });
      return ok({ asset: { id: asset.id, url: (variants as any)?.email?.url ?? asset.url, originalUrl: asset.url, width, height, name: t.name, alt: asset.alt } });
    }

    if (!body.title) return fail("Give the resource a title.");
    let slug = slugify(body.slug || body.title) || `resource-${nanoid(6)}`;
    if (await prisma.emailResource.findUnique({ where: { slug } })) slug = `${slug}-${nanoid(4).toLowerCase().replace(/[^a-z0-9]/g, "x")}`;
    const resource = await prisma.emailResource.create({
      data: {
        slug, title: body.title, description: body.description || null, category: body.category || null, originalName: t.name, mime: t.mime, size: info.size,
        sha256: info.sha256, storageKey: t.key, thumbnailUrl: body.thumbnailUrl && /^https:\/\//i.test(body.thumbnailUrl) || body.thumbnailUrl?.startsWith("/media/") ? body.thumbnailUrl : null,
        visibility: t.visibility === "private" ? "RESTRICTED" : "PUBLIC", uploadedBy: session.adminUserId,
      },
    });
    await audit(session.adminUserId, "resource.upload", "resource", resource.id, { size: info.size, visibility: resource.visibility });
    return ok({ resource: { id: resource.id, slug: resource.slug, sha256: resource.sha256, size: resource.size } });
  });
}
