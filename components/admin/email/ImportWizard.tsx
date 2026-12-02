"use client";

import { useRef, useState } from "react";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import { Notice, Skeleton } from "@/components/ui/States";
import { invalidateApi, useApi } from "@/hooks/useApi";
import { apiFetch, jsonInit } from "@/lib/api";
import { applyMapping, FIELD_ALIASES, type ColumnMapping, type ImportField } from "@/lib/broadcast/recipients";

type Parsed = { fileName: string; source: string; headers: string[]; rows: string[][]; mapping: ColumnMapping; confident: boolean; truncated: boolean; totalRows: number; maxRows: number };
type Item = { id: string; email: string; name: string | null; fields: Record<string, string> | null; selected: boolean; validation: string; consent: string; flags?: { duplicateInFile: boolean; knownStudent: boolean; knownSubscriber: boolean; suppressed: boolean; unsubscribed: boolean } };
type Review = { import: { id: string; fileName: string; fileType: string }; summary: { total: number; valid: number; invalid: number; duplicate: number; suppressed: number; consentPending: number; selected: number }; items: Item[]; total: number; page: number; size: number };

const FIELD_LABEL: Record<string, string> = { email: "Email", name: "Full name", firstName: "First name", lastName: "Last name", university: "University", intake: "Intake", status: "Status", embassy: "Embassy" };
const cell = "w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-[13px] hover:border-line-strong focus:border-ink-600 focus:bg-paper-raised focus:outline-none";

/** Upload → (map columns) → chunked save → editable review table. The original file is never stored. */
export default function ImportWizard({ importIds, onChange }: { importIds: string[]; onChange: (ids: string[]) => void }) {
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [busy, setBusy] = useState<string>("");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [reviewId, setReviewId] = useState<string | null>(importIds[importIds.length - 1] ?? null);
  const input = useRef<HTMLInputElement>(null);

  async function pick(file: File) {
    setError("");
    setBusy("Reading file…");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await apiFetch<Parsed>("/api/admin/email/imports/parse", { method: "POST", body: fd });
      setParsed(res);
      setMapping(res.mapping);
      if (res.confident && res.rows.length) await save(res, res.mapping);
    } catch (e: any) {
      setError(e?.message || "This file could not be read.");
    } finally {
      setBusy("");
    }
  }

  async function save(p: Parsed, m: ColumnMapping) {
    if (m.email === undefined) return setError("Choose which column holds the email address.");
    setBusy("Importing…");
    setError("");
    setProgress(0);
    try {
      const recipients = applyMapping({ headers: p.headers, rows: p.rows, source: p.source }, m);
      const { id } = await apiFetch<{ id: string }>("/api/admin/email/imports", jsonInit("POST", { fileName: p.fileName, fileType: p.source }));
      const CHUNK = 1000;
      for (let i = 0; i < recipients.length; i += CHUNK) {
        const rows = recipients.slice(i, i + CHUNK).map((r) => ({ email: r.email, name: r.name, fields: r.fields }));
        await apiFetch(`/api/admin/email/imports/${id}/rows`, jsonInit("POST", { rows }));
        setProgress(Math.min(1, (i + CHUNK) / recipients.length));
        await new Promise((r) => setTimeout(r)); // yield to the UI between chunks
      }
      onChange([...importIds, id]);
      setReviewId(id);
      setParsed(null);
    } catch (e: any) {
      setError(e?.message || "Import failed.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-3">
      {error && <Notice tone="error">{error}</Notice>}
      {!parsed && (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) void pick(f); }}
          className="grid place-items-center rounded-xl border-2 border-dashed border-line-strong p-6 text-center"
        >
          <Icon name="upload" size={20} className="text-mute" />
          <p className="mt-1.5 text-sm">Drop a CSV, XLSX, TXT or Markdown file</p>
          <Button size="sm" variant="secondary" className="mt-2" loading={!!busy} onClick={() => input.current?.click()}>{busy || "Choose file"}</Button>
          <input ref={input} type="file" accept=".csv,.xlsx,.txt,.md,.markdown" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void pick(f); e.target.value = ""; }} />
          <p className="mt-2 max-w-md text-xs text-mute">Columns such as Email, Name, First name, Last name, University, Intake and Status are detected automatically. The file is read in memory and not stored. Importing never subscribes anyone.</p>
        </div>
      )}
      {busy === "Importing…" && <div className="h-1.5 overflow-hidden rounded-full bg-paper-sunk"><div className="h-full bg-ink-800 transition-all" style={{ width: `${progress * 100}%` }} /></div>}

      {parsed && (
        <div className="space-y-3 rounded-xl border border-line p-3">
          <p className="text-[13px] font-semibold">Match the columns in {parsed.fileName}</p>
          {parsed.truncated && <Notice tone="info">Only the first {parsed.maxRows.toLocaleString("en-US")} of {parsed.totalRows.toLocaleString("en-US")} rows will be imported.</Notice>}
          <div className="grid gap-2 sm:grid-cols-2">
            {(Object.keys(FIELD_ALIASES) as ImportField[]).map((f) => (
              <label key={f} className="text-[12px] font-medium">{FIELD_LABEL[f]}{f === "email" && <span className="text-red-600"> *</span>}
                <select value={mapping[f] ?? ""} onChange={(e) => setMapping((m) => ({ ...m, [f]: e.target.value === "" ? undefined : Number(e.target.value) }))} className="mt-0.5 w-full rounded-lg border border-line-strong bg-paper-raised px-2 py-1.5 text-[13px]">
                  <option value="">Not in file</option>
                  {parsed.headers.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
                </select>
              </label>
            ))}
          </div>
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full text-left text-[12px]"><thead className="bg-paper-sunk text-mute"><tr>{parsed.headers.map((h, i) => <th key={i} className="whitespace-nowrap px-2 py-1 font-medium">{h || `Column ${i + 1}`}</th>)}</tr></thead>
              <tbody>{parsed.rows.slice(0, 4).map((r, i) => <tr key={i} className="border-t border-line">{parsed.headers.map((_, c) => <td key={c} className="max-w-[180px] truncate px-2 py-1">{r[c]}</td>)}</tr>)}</tbody></table>
          </div>
          <div className="flex gap-2">
            <Button size="sm" loading={!!busy} onClick={() => void save(parsed, mapping)}>Import {Math.min(parsed.rows.length, parsed.maxRows).toLocaleString("en-US")} rows</Button>
            <Button size="sm" variant="ghost" onClick={() => setParsed(null)}>Cancel</Button>
          </div>
        </div>
      )}

      {importIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-mute">Imports in this audience:</span>
          {importIds.map((id, i) => (
            <span key={id} className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 ${reviewId === id ? "border-ink-700 bg-paper-sunk" : "border-line"}`}>
              <button type="button" onClick={() => setReviewId(id)} className="font-medium">Import {i + 1}</button>
              <button type="button" aria-label={`Remove import ${i + 1}`} onClick={() => { onChange(importIds.filter((x) => x !== id)); if (reviewId === id) setReviewId(null); void apiFetch(`/api/admin/email/imports/${id}`, { method: "DELETE" }); }} className="text-mute hover:text-red-600"><Icon name="close" size={12} /></button>
            </span>
          ))}
        </div>
      )}
      {reviewId && importIds.includes(reviewId) && <ImportReview key={reviewId} id={reviewId} />}
    </div>
  );
}

function ImportReview({ id }: { id: string }) {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const url = `/api/admin/email/imports/${id}?page=${page}&q=${encodeURIComponent(q)}&filter=${filter}`;
  const { data, loading, error } = useApi<Review>(url);
  const refresh = () => invalidateApi(`/api/admin/email/imports/${id}`);

  async function patch(rowId: string, body: Record<string, unknown>) {
    await apiFetch(`/api/admin/email/imports/${id}/rows/${rowId}`, jsonInit("PATCH", body)).catch(() => undefined);
    refresh();
  }
  async function bulk(body: Record<string, unknown>) {
    await apiFetch(`/api/admin/email/imports/${id}/rows`, jsonInit("PATCH", body)).catch(() => undefined);
    refresh();
  }

  if (error) return <Notice tone="error">{error.message}</Notice>;
  if (!data) return <Skeleton className="h-40 w-full" />;
  const s = data.summary;
  const chips: [string, number, string][] = [["Valid", s.valid, "text-green-700"], ["Invalid", s.invalid, "text-red-700"], ["Already known", s.duplicate, "text-amber-700"], ["Suppressed", s.suppressed, "text-red-700"], ["Consent pending", s.consentPending, "text-amber-700"]];
  return (
    <div className="space-y-2.5 rounded-xl border border-line p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-semibold">{data.import.fileName}</p>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12px]">{chips.map(([l, n, c]) => <span key={l}><span className={`font-semibold tabular-nums ${c}`}>{n.toLocaleString("en-US")}</span> <span className="text-mute">{l}</span></span>)}</div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search recipients" aria-label="Search imported recipients" className="min-w-[140px] flex-1 rounded-lg border border-line-strong bg-paper-raised px-2.5 py-1.5 text-[13px]" />
        <select value={filter} onChange={(e) => { setFilter(e.target.value); setPage(1); }} aria-label="Filter" className="rounded-lg border border-line-strong bg-paper-raised px-2 py-1.5 text-[13px]"><option value="all">All</option><option value="valid">Valid</option><option value="invalid">Invalid</option><option value="excluded">Deselected</option></select>
        <Button size="sm" variant="outline" onClick={() => bulk({ selectAll: true })}>Select all valid</Button>
        <Button size="sm" variant="outline" onClick={() => bulk({ selectAll: false })}>Deselect all</Button>
        {s.invalid > 0 && <Button size="sm" variant="outline" onClick={() => bulk({ removeInvalid: true })}>Remove invalid</Button>}
        {s.duplicate > 0 && <Button size="sm" variant="outline" onClick={() => bulk({ removeDuplicates: true })}>Remove file duplicates</Button>}
      </div>
      <div className={`overflow-x-auto rounded-lg border border-line ${loading ? "opacity-60" : ""}`}>
        <table className="w-full min-w-[640px] text-left text-[12px]">
          <thead className="bg-paper-sunk text-mute"><tr><th className="w-8 px-2 py-1.5"><span className="sr-only">Include</span></th><th className="px-1 py-1.5 font-medium">Name</th><th className="px-1 py-1.5 font-medium">Email</th><th className="px-1 py-1.5 font-medium">Details</th><th className="px-1 py-1.5 font-medium">Source</th><th className="px-1 py-1.5 font-medium">Consent</th><th className="px-1 py-1.5 font-medium">Check</th><th className="w-8" /></tr></thead>
          <tbody>
            {data.items.map((r) => {
              const f = r.flags;
              const note = r.validation === "INVALID" ? ["Invalid", "text-red-700"] : f?.suppressed || f?.unsubscribed ? ["Suppressed", "text-red-700"] : f?.duplicateInFile ? ["Duplicate in file", "text-amber-700"] : f?.knownStudent ? ["Tracked student", "text-blue-700"] : f?.knownSubscriber ? ["Subscriber", "text-blue-700"] : ["Valid", "text-green-700"];
              return (
                <tr key={r.id} className="border-t border-line">
                  <td className="px-2"><input type="checkbox" aria-label={`Include ${r.email}`} checked={r.selected} disabled={r.validation === "INVALID"} onChange={(e) => patch(r.id, { selected: e.target.checked })} /></td>
                  <td><input className={cell} defaultValue={r.name || ""} aria-label="Name" onBlur={(e) => e.target.value !== (r.name || "") && patch(r.id, { name: e.target.value })} /></td>
                  <td><input className={`${cell} ${r.validation === "INVALID" ? "!border-red-400" : ""}`} defaultValue={r.email} aria-label="Email address" onBlur={(e) => e.target.value !== r.email && patch(r.id, { email: e.target.value })} /></td>
                  <td className="max-w-[160px] truncate px-1 text-mute">{Object.values(r.fields || {}).filter(Boolean).join(" · ")}</td>
                  <td className="px-1 text-mute">File</td>
                  <td className="px-1">{r.consent === "subscribed" ? "Subscribed" : r.consent === "blocked" ? "Blocked" : "Pending"}</td>
                  <td className={`px-1 font-medium ${note[1]}`}>{note[0]}</td>
                  <td><button type="button" aria-label={`Remove ${r.email}`} onClick={async () => { await apiFetch(`/api/admin/email/imports/${id}/rows/${r.id}`, { method: "DELETE" }).catch(() => undefined); refresh(); }} className="grid h-7 w-7 place-items-center rounded text-mute hover:text-red-600"><Icon name="close" size={13} /></button></td>
                </tr>
              );
            })}
            {!data.items.length && <tr><td colSpan={8} className="px-3 py-6 text-center text-mute">No recipients match.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between text-xs text-mute">
        <span>{s.selected.toLocaleString("en-US")} selected of {s.total.toLocaleString("en-US")}</span>
        <span className="flex items-center gap-2">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          Page {page} of {Math.max(1, Math.ceil(data.total / data.size))}
          <Button size="sm" variant="outline" disabled={page * data.size >= data.total} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </span>
      </div>
    </div>
  );
}
