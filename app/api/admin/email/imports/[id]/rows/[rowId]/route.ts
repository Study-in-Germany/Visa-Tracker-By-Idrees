import { z } from "zod";
import { prisma } from "@/lib/db";
import { run, ok, readJson, fail } from "@/lib/broadcast/http";
import { normalizeEmail } from "@/lib/broadcast/recipients";

export const dynamic = "force-dynamic";

const schema = z.object({ email: z.string().max(254).optional(), name: z.string().max(120).optional(), selected: z.boolean().optional() });

export async function PATCH(req: Request, { params }: { params: { id: string; rowId: string } }) {
  return run(async () => {
    const body = schema.parse(await readJson(req));
    const data: Record<string, unknown> = {};
    if (body.name !== undefined) data.name = body.name || null;
    if (body.email !== undefined) {
      const email = normalizeEmail(body.email);
      data.email = email || body.email.slice(0, 254);
      data.validation = email ? "VALID" : "INVALID";
      if (email) data.selected = true;
    }
    if (body.selected !== undefined) data.selected = body.selected;
    const res = await prisma.emailImportRow.updateMany({ where: { id: params.rowId, importId: params.id }, data });
    if (!res.count) return fail("Row not found.", 404);
    return ok({ ok: true });
  });
}

export async function DELETE(_req: Request, { params }: { params: { id: string; rowId: string } }) {
  return run(async () => {
    await prisma.emailImportRow.deleteMany({ where: { id: params.rowId, importId: params.id } });
    return ok({ ok: true });
  });
}
