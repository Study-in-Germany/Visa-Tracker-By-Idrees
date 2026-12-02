import { run, ok, fail } from "@/lib/broadcast/http";
import { detectColumns, MAX_IMPORT_BYTES } from "@/lib/broadcast/recipients";
import { parseRecipientFile } from "@/lib/broadcast/recipients-server";
import { getLimits } from "@/lib/broadcast/config";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Parses an uploaded CSV / XLSX / TXT / Markdown file and returns the table plus a detected column mapping.
 * The file itself is never stored: it lives in memory for this request only.
 */
export async function POST(req: Request) {
  return run(async () => {
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) return fail("Choose a file to import.");
    if (file.size > MAX_IMPORT_BYTES) return fail("File is too large (max 5 MB).", 413);
    const buf = Buffer.from(await file.arrayBuffer());
    let table;
    try {
      table = await parseRecipientFile(file.name, buf);
    } catch (e) {
      return fail(e instanceof Error ? e.message : "This file could not be read.", 422);
    }
    const limits = await getLimits();
    const truncated = table.rows.length > limits.maxImportRows;
    const rows = table.rows.slice(0, limits.maxImportRows);
    const { mapping, confident } = detectColumns(table.headers, rows);
    return ok({ fileName: file.name.slice(0, 160), source: table.source, headers: table.headers, rows, mapping, confident, truncated, totalRows: table.rows.length, maxRows: limits.maxImportRows });
  });
}
