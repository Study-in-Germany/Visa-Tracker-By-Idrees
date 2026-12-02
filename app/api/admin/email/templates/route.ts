import { z } from "zod";
import { prisma } from "@/lib/db";
import { run, ok, readJson } from "@/lib/broadcast/http";
import { sanitizeDoc } from "@/lib/broadcast/blocks";
import { SYSTEM_TEMPLATES, TEMPLATE_CATEGORIES } from "@/lib/broadcast/templates";
import { audit } from "@/lib/broadcast/config";

export const dynamic = "force-dynamic";

export async function GET() {
  return run(async () => {
    const custom = await prisma.emailTemplate.findMany({ where: { isSystem: false }, orderBy: { updatedAt: "desc" }, take: 200, select: { id: true, name: true, category: true, description: true, updatedAt: true, currentVersion: true } });
    return ok({
      categories: TEMPLATE_CATEGORIES,
      templates: [
        ...SYSTEM_TEMPLATES.map((t) => ({ id: `sys:${t.key}`, name: t.name, category: t.category, description: t.description, thumb: t.thumb, system: true, subject: t.subject, previewText: t.previewText })),
        ...custom.map((t) => ({ id: t.id, name: t.name, category: t.category, description: t.description, thumb: ["title", "lines", "button"], system: false, subject: "", previewText: "" })),
      ],
    });
  });
}

const schema = z.object({ name: z.string().trim().min(1).max(80), category: z.string().max(60).default("Newsletters"), description: z.string().max(200).optional(), content: z.unknown() });

export async function POST(req: Request) {
  return run(async (session) => {
    const body = schema.parse(await readJson(req));
    const doc = sanitizeDoc(body.content);
    const t = await prisma.emailTemplate.create({
      data: { name: body.name, category: body.category, description: body.description, createdBy: session.adminUserId, versions: { create: { version: 1, content: doc as any, createdBy: session.adminUserId } } },
    });
    await audit(session.adminUserId, "template.create", "template", t.id);
    return ok({ id: t.id });
  });
}
