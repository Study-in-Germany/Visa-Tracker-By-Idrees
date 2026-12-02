import { parseCSV } from "@/lib/csv";
import { MAX_IMPORT_BYTES, MAX_IMPORT_ROWS, normalizeEmail, type ParsedTable } from "./recipients";

// ───────────── File parsing ─────────────

function parseMarkdownTable(text: string): ParsedTable | null {
  const lines = text.replace(/\r/g, "").split("\n");
  for (let i = 0; i < lines.length - 1; i++) {
    if (/^\s*\|.*\|\s*$/.test(lines[i]) && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1])) {
      const split = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim().replace(/^\[([^\]]*)\]\(mailto:[^)]*\)$/, "$1"));
      const headers = split(lines[i]);
      const rows: string[][] = [];
      for (let j = i + 2; j < lines.length && /^\s*\|/.test(lines[j]); j++) rows.push(split(lines[j]));
      return { headers, rows, source: "markdown-table" };
    }
  }
  return null;
}

/**
 * Parses an uploaded recipient file into a table. Supported: CSV, XLSX, TXT, Markdown.
 * Free text is only accepted when it is a clear list (one address per line / delimited addresses); prose is not mined for addresses.
 */
export async function parseRecipientFile(name: string, buf: Buffer): Promise<ParsedTable> {
  if (buf.length > MAX_IMPORT_BYTES) throw new Error("File is too large (max 5 MB).");
  const lower = name.toLowerCase();
  if (lower.endsWith(".xlsx")) {
    if (buf.subarray(0, 2).toString("latin1") !== "PK") throw new Error("This is not a valid .xlsx file.");
    const { readSheet } = await import("read-excel-file/node");
    const sheet = await readSheet(buf);
    const cells = sheet.map((r: unknown[]) => r.map((c: unknown) => (c == null ? "" : c instanceof Date ? c.toISOString().slice(0, 10) : String(c).trim())));
    const [headers = [], ...rows] = cells;
    return { headers, rows, source: "xlsx" };
  }
  const text = buf.toString("utf8").replace(/^﻿/, "");
  if (/\u0000/.test(text.slice(0, 2000))) throw new Error("This does not look like a text file.");
  if (lower.endsWith(".csv")) {
    const delim = (text.split("\n", 1)[0].match(/;/g) || []).length > (text.split("\n", 1)[0].match(/,/g) || []).length ? ";" : ",";
    const records = parseCSV(delim === ";" ? text.replace(/;/g, ",") : text);
    const headers = records.length ? Object.keys(records[0]) : text.split("\n", 1)[0].split(",").map((h) => h.trim());
    return { headers, rows: records.map((r) => headers.map((h) => r[h] ?? "")), source: "csv" };
  }
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
    const table = parseMarkdownTable(text);
    if (table) return table;
    return listTable(text, "markdown-list");
  }
  if (lower.endsWith(".txt")) return listTable(text, "text-list");
  throw new Error("Unsupported file type. Use .csv, .xlsx, .txt or .md.");
}

function listTable(text: string, source: string): ParsedTable {
  const rows: string[][] = [];
  for (const line of text.replace(/\r/g, "").split("\n")) {
    const cleaned = line.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "").trim();
    if (!cleaned) continue;
    // Accept "Name <email>" or lines made only of addresses (comma/semicolon/space separated).
    const angle = /^(.*?)\s*<([^<>\s]+@[^<>\s]+)>\s*$/.exec(cleaned);
    if (angle) { rows.push([angle[2], angle[1].replace(/^["']|["']$/g, "")]); continue; }
    const tokens = cleaned.split(/[\s,;]+/).filter(Boolean);
    if (tokens.length && tokens.every((t) => normalizeEmail(t) || /^\[.*\]\(mailto:.*\)$/.test(t) || t.includes("@"))) {
      for (const t of tokens) rows.push([t.replace(/^\[([^\]]*)\]\(mailto:[^)]*\)$/, "$1"), ""]);
    }
    // Any other line (prose) is deliberately ignored.
  }
  return { headers: ["email", "name"], rows: rows.slice(0, MAX_IMPORT_ROWS), source };
}
