import { z } from "zod";
import { prisma } from "@/lib/db";
import { run, ok, readJson, fail } from "@/lib/broadcast/http";
import { sanitizeDoc } from "@/lib/broadcast/blocks";
import { getSystemTemplate } from "@/lib/broadcast/templates";
import { audit } from "@/lib/broadcast/config";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  return run(async () => {
    if (params.id.startsWith("sys:")) {
      const t = getSystemTemplate(params.id.slice(4));
      if (!t) return fail("Template not found.", 404);
      return ok({ id: params.id, name: t.name, category: t.category, subject: t.subject, previewText: t.previewText, content: t.doc, system: true });
    }
    const t = await prisma.emailTemplate.findUnique({ where: { id: params.id }, include: { versions: { orderBy: { version: "desc" }, take: 1 } } });
    if (!t || !t.versions[0]) return fail("Template not found.", 404);
    return ok({ id: t.id, name: t.name, category: t.category, subject: "", previewText: "", content: sanitizeDoc(t.versions[0].content), system: false, version: t.versions[0].version });
  });
}

const patch = z.object({ name: z.string().trim().min(1).max(80).optional(), category: z.string().max(60).optional(), content: z.unknown().optional() });

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  return run(async (session) => {
    const body = patch.parse(await readJson(req));
    const t = await prisma.emailTemplate.findUnique({ where: { id: params.id } });
    if (!t || t.isSystem) return fail("Template not found.", 404);
    const version = body.content !== undefined ? t.currentVersion + 1 : t.currentVersion;
    await prisma.$transaction([
      prisma.emailTemplate.update({ where: { id: t.id }, data: { name: body.name ?? t.name, category: body.category ?? t.category, currentVersion: version } }),
      ...(body.content !== undefined ? [prisma.emailTemplateVersion.create({ data: { templateId: t.id, version, content: sanitizeDoc(body.content) as any, createdBy: session.adminUserId } })] : []),
    ]);
    await audit(session.adminUserId, "template.update", "template", t.id);
    return ok({ ok: true, version });
  });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  return run(async (session) => {
    const res = await prisma.emailTemplate.deleteMany({ where: { id: params.id, isSystem: false } });
    if (!res.count) return fail("Template not found.", 404);
    await audit(session.adminUserId, "template.delete", "template", params.id);
    return ok({ ok: true });
  });
}
