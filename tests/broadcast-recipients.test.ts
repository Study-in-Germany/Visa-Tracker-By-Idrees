import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { applyMapping, detectColumns, normalizeEmail, splitEmailTokens } from "../lib/broadcast/recipients";
import { parseRecipientFile } from "../lib/broadcast/recipients-server";

const fixture = (n: string) => readFileSync(path.join(__dirname, "fixtures", n));

test("normalizeEmail lower-cases, trims and rejects malformed or injectable addresses", () => {
  assert.equal(normalizeEmail("  Sara@Example.COM "), "sara@example.com");
  assert.equal(normalizeEmail("mailto:a@b.co"), "a@b.co");
  for (const bad of ["", "no-at", "a@b", "a@@b.co", "a b@c.co", "a@b.co\r\nBcc: x@y.co", "a..b@c.co", ".a@c.co", "a@-b.co", "<script>@x.co", "a@b.co,c@d.co"]) assert.equal(normalizeEmail(bad), "", bad);
  assert.equal(normalizeEmail("x".repeat(65) + "@a.co"), "");
});

test("splitEmailTokens handles commas, semicolons, spaces and new lines", () => {
  const t = splitEmailTokens("a@x.co, b@x.co;c@x.co\nd@x.co  nonsense\r\ne@x.co");
  assert.deepEqual(t.filter((x) => x.email).map((x) => x.email), ["a@x.co", "b@x.co", "c@x.co", "d@x.co", "e@x.co"]);
  assert.equal(t.filter((x) => !x.email).length, 1);
});

test("CSV import detects columns, normalises addresses and flags invalid rows", async () => {
  const table = await parseRecipientFile("list.csv", fixture("recipients.csv"));
  const { mapping, confident } = detectColumns(table.headers, table.rows);
  assert.equal(confident, true);
  const rows = applyMapping(table, mapping);
  assert.equal(rows.length, 4);
  assert.equal(rows[1].email, "sara@example.com");
  assert.equal(rows[1].fields.university, "RWTH Aachen, Germany"); // quoted comma preserved
  assert.equal(rows[2].validation, "INVALID");
  assert.equal(rows[0].fields.status, "Waiting list");
});

test("XLSX import reads sheets, maps First/Last name and email address columns", async () => {
  const table = await parseRecipientFile("list.xlsx", fixture("recipients.xlsx"));
  const { mapping, confident } = detectColumns(table.headers, table.rows);
  assert.equal(confident, true);
  const rows = applyMapping(table, mapping);
  assert.deepEqual(rows.map((r) => [r.email, r.name, r.validation]), [["ahmed@example.com", "Ahmed Khan", "VALID"], ["sara@example.com", "Sara Ali", "VALID"], ["not-an-email", "Bad Row", "INVALID"]]);
  assert.equal(rows[0].fields.intake, "Winter 2026");
});

test("XLSX parser refuses files that are not real workbooks", async () => {
  await assert.rejects(() => parseRecipientFile("fake.xlsx", Buffer.from("just text, not a zip")), /not a valid/);
});

test("Markdown tables and mailto links are parsed", async () => {
  const table = await parseRecipientFile("list.md", fixture("recipients.md"));
  assert.equal(table.source, "markdown-table");
  const rows = applyMapping(table, detectColumns(table.headers, table.rows).mapping);
  assert.deepEqual(rows.map((r) => r.email), ["ahmed@example.com", "sara@example.com"]);
  assert.equal(rows[0].name, "Ahmed Khan");
});

test("TXT lists extract only clearly formatted addresses and ignore prose", async () => {
  const table = await parseRecipientFile("list.txt", fixture("recipients.txt"));
  const rows = applyMapping(table, { email: 0, name: 1 });
  assert.deepEqual(rows.map((r) => r.email), ["ahmed@example.com", "sara@example.com", "zain@example.com", "hira@example.com", "omar@example.com"]);
  assert.equal(rows[1].name, "Sara Ali");
});

test("uncertain headers fall back to the column that looks like emails and report low confidence", () => {
  const { mapping, confident } = detectColumns(["Contact", "Who"], [["a@x.co", "A"], ["b@x.co", "B"], ["c@x.co", "C"]]);
  assert.equal(mapping.email, 0);
  assert.equal(confident, false);
});

test("unsupported and binary files are rejected", async () => {
  await assert.rejects(() => parseRecipientFile("doc.pdf", Buffer.from("%PDF-1.4")), /Unsupported/);
  await assert.rejects(() => parseRecipientFile("x.txt", Buffer.from([0, 1, 2, 3, 0, 0])), /text file/);
});
