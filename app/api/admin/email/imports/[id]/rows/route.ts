import { z } from "zod";
import { prisma } from "@/lib/db";
import { run, ok, readJson, fail } from "@/lib/broadcast/http";
import { getLimits } from "@/lib/broadcast/config";
import { normalizeEmail } from "@/lib/broadcast/recipients";

export const dynamic = "force-dynamic";

const rowSchema = z.object({
  email: z.string().max(254), name: z.string().max(120).optional().default(""),
  fields: z.record(z.string().max(160)).optional().default({}),
});

/** Appends a chunk of rows (client sends at most 1,500 per request). Addresses are re-validated server-side. */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  return run(async () => {
    const { rows } = z.object({ rows: z.array(rowSchema).min(1).max(1500) }).parse(await readJson(req));
    const imp = await prisma.emailImport.findUnique({ where: { id: params.id } });
    if (!imp) return fail("Import not found.", 404);
    const limits = await getLimits();
    const existing = await prisma.emailImportRow.count({ where: { importId: imp.id } });
    if (existing + rows.length > limits.maxImportRows) return fail(`An import can hold at most ${limits.maxImportRows.toLocaleString("en-US")} recipients.`, 413);
    const data = rows.map((r) => {
      const email = normalizeEmail(r.email);
      return { importId: imp.id, email: email || r.email.slice(0, 254), name: r.name || null, fields: r.fields, validation: email ? "VALID" : "INVALID", consent: "PENDING", selected: !!email };
    });
    await prisma.emailImportRow.createMany({ data });
    return ok({ added: data.length });
  });
}

const patchSchema = z.object({ selectAll: z.boolean().optional(), removeInvalid: z.boolean().optional(), removeDuplicates: z.boolean().optional() });

/** Bulk edits: select/deselect everything, remove invalid rows, or drop in-file duplicates. */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  return run(async () => {
    const body = patchSchema.parse(await readJson(req));
    if (body.selectAll !== undefined) await prisma.emailImportRow.updateMany({ where: { importId: params.id, validation: "VALID" }, data: { selected: body.selectAll } });
    if (body.removeInvalid) await prisma.emailImportRow.deleteMany({ where: { importId: params.id, validation: "INVALID" } });
    if (body.removeDuplicates) {
      await prisma.$executeRaw`DELETE FROM "EmailImportRow" a USING "EmailImportRow" b WHERE a."importId" = ${params.id} AND b."importId" = a."importId" AND lower(a.email) = lower(b.email) AND a.id > b.id`;
    }
    return ok({ ok: true });
  });
}
