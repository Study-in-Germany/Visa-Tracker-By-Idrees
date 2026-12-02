
/** Recipient field aliases recognised in imported files. */
export const FIELD_ALIASES: Record<string, RegExp> = {
  email: /^(e-?mail|e-?mail address|email_address|mail|emailaddress)$/i,
  name: /^(name|full name|full_name|fullname|student|student name)$/i,
  firstName: /^(first ?name|first_name|given name|forename)$/i,
  lastName: /^(last ?name|last_name|surname|family name)$/i,
  university: /^(university|uni|institution)$/i,
  intake: /^(intake|semester|term)$/i,
  status: /^(status|visa status|application status)$/i,
  embassy: /^(embassy|consulate)$/i,
};
export type ImportField = keyof typeof FIELD_ALIASES;

export const MAX_IMPORT_ROWS = 20_000;
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

/** Lower-cases and trims; returns "" for anything unsafe or malformed (including header-injection characters). */
export function normalizeEmail(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const v = raw.trim().replace(/^mailto:/i, "").replace(/^<|>$/g, "").trim().toLowerCase();
  if (!v || v.length > 254 || /[\s\u0000-\u001f,;<>"()]/.test(v)) return "";
  const [local, domain] = v.split("@");
  if (!local || !domain || local.length > 64) return "";
  if (!EMAIL_RE.test(v)) return "";
  if (/\.\./.test(v) || local.startsWith(".") || local.endsWith(".")) return "";
  return v;
}

/** Splits a pasted blob on commas, semicolons, whitespace and newlines and returns every token with its normalised address (or "" when invalid). */
export function splitEmailTokens(text: string): { raw: string; email: string }[] {
  return text
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, MAX_IMPORT_ROWS)
    .map((raw) => ({ raw, email: normalizeEmail(raw) }));
}

export type ParsedTable = { headers: string[]; rows: string[][]; source: string };
export type ColumnMapping = Partial<Record<ImportField, number>>;

/** Detect which column holds which field. Returns the mapping and whether it is confident enough to skip manual mapping. */
export function detectColumns(headers: string[], rows: string[][]): { mapping: ColumnMapping; confident: boolean } {
  const mapping: ColumnMapping = {};
  headers.forEach((h, i) => {
    const key = h.trim();
    for (const [field, re] of Object.entries(FIELD_ALIASES)) {
      if (re.test(key) && mapping[field as ImportField] === undefined) mapping[field as ImportField] = i;
    }
  });
  if (mapping.email === undefined) {
    // Fall back to the column where most values look like email addresses.
    let best = -1, bestScore = 0;
    for (let c = 0; c < headers.length; c++) {
      const sample = rows.slice(0, 50);
      const hits = sample.filter((r) => normalizeEmail(r[c] ?? "")).length;
      if (hits > bestScore) { best = c; bestScore = hits; }
    }
    if (best >= 0 && bestScore >= Math.max(1, Math.floor(rows.slice(0, 50).length * 0.6))) mapping.email = best;
  }
  return { mapping, confident: mapping.email !== undefined && headers[mapping.email] !== undefined && FIELD_ALIASES.email.test(headers[mapping.email].trim()) };
}

export type ImportedRecipient = {
  email: string;
  name: string;
  fields: Record<string, string>;
  validation: "VALID" | "INVALID";
  line: number;
};

export function applyMapping(table: ParsedTable, mapping: ColumnMapping): ImportedRecipient[] {
  const get = (r: string[], f: ImportField) => (mapping[f] === undefined ? "" : (r[mapping[f]!] ?? "").trim());
  const out: ImportedRecipient[] = [];
  table.rows.slice(0, MAX_IMPORT_ROWS).forEach((r, i) => {
    const rawEmail = get(r, "email");
    if (!rawEmail && !r.some((c) => (c ?? "").trim())) return;
    const email = normalizeEmail(rawEmail);
    const name = get(r, "name") || [get(r, "firstName"), get(r, "lastName")].filter(Boolean).join(" ");
    const fields: Record<string, string> = {};
    for (const f of ["university", "intake", "status", "embassy"] as ImportField[]) {
      const v = get(r, f);
      if (v) fields[f] = v.slice(0, 160);
    }
    out.push({ email: email || rawEmail.slice(0, 254), name: name.slice(0, 120), fields, validation: email ? "VALID" : "INVALID", line: i + 1 });
  });
  return out;
}

