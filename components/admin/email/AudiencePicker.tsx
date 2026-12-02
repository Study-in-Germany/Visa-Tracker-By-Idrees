"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import { Notice, Skeleton } from "@/components/ui/States";
import { useApi } from "@/hooks/useApi";
import { apiFetch, jsonInit } from "@/lib/api";
import type { AudienceDef, AudienceSummary } from "@/lib/broadcast/audience-types";
import ImportWizard from "./ImportWizard";
import { useDebouncedEffect } from "./shared";

const VISA_STATUSES = [["WAITING_LIST", "Waiting list"], ["WAITING_FOR_SUBMISSION", "Waiting for submission"], ["SUBMISSION_RECEIVED", "Submission received"], ["UNDER_CORRECTION", "Under correction"], ["APPOINTMENT_SCHEDULED", "Appointment scheduled"], ["PROCESSING", "Processing"], ["VISA_ISSUED", "Visa issued"], ["VISA_REJECTED", "Visa rejected"], ["WITHDRAWN", "Withdrawn"]] as const;
const DATE_FIELDS = [["createdAt", "Registration date"], ["waitingListDate", "Waiting list date"], ["submissionInviteDate", "Submission invite date"], ["documentSubmissionDate", "Document submission date"], ["appointmentDate", "Appointment date"], ["decisionDate", "Decision date"]] as const;

type StudentRow = { id: string; publicId: string; name: string; email: string; university: string | null; intake: string | null; embassy: string; visaStatus: string; consent: string };
type StudentsRes = { items: StudentRow[]; total: number; page: number; size: number; facets?: { universities: string[]; intakes: string[]; embassies: string[]; categories: string[] } };

const field = "rounded-lg border border-line-strong bg-paper-raised px-2.5 py-1.5 text-[13px] focus:border-ink-600 focus:outline-none focus:ring-1 focus:ring-ink-600";

function MultiPick({ label, options, value, onChange }: { label: string; options: { v: string; l: string }[]; value: string[]; onChange: (v: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);
  const shown = options.filter((o) => o.l.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open} className={`${field} flex min-h-[34px] items-center gap-1.5 ${value.length ? "border-ink-700 font-medium" : ""}`}>
        {label}{value.length > 0 && <span className="rounded bg-ink-800 px-1 text-[11px] text-paper-raised">{value.length}</span>}
        <Icon name="chevronDown" size={13} className="text-mute" />
      </button>
      {open && (
        <div className="absolute left-0 z-30 mt-1 w-64 rounded-lg border border-line-strong bg-paper-raised p-1.5 shadow-lg">
          {options.length > 8 && <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label={`Search ${label}`} className={`${field} mb-1 w-full`} />}
          <ul role="listbox" aria-multiselectable="true" className="max-h-56 overflow-auto">
            {shown.map((o) => (
              <li key={o.v}><label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-[13px] hover:bg-[rgb(var(--hover))]"><input type="checkbox" checked={value.includes(o.v)} onChange={(e) => onChange(e.target.checked ? [...value, o.v] : value.filter((x) => x !== o.v))} /> <span className="truncate">{o.l}</span></label></li>
            ))}
            {!shown.length && <li className="px-2 py-2 text-xs text-mute">No options</li>}
          </ul>
          {value.length > 0 && <button type="button" onClick={() => onChange([])} className="mt-1 w-full rounded px-2 py-1 text-left text-xs text-mute hover:bg-[rgb(var(--hover))]">Clear</button>}
        </div>
      )}
    </div>
  );
}

const CONSENT_LABEL: Record<string, string> = { subscribed: "Subscribed", unconfirmed: "Unconfirmed", unsubscribed: "Unsubscribed", suppressed: "Suppressed" };
const CONSENT_CLS: Record<string, string> = { subscribed: "text-green-700", unconfirmed: "text-amber-700", unsubscribed: "text-red-700", suppressed: "text-red-700" };

function StudentsPanel({ audience, onChange }: { audience: AudienceDef; onChange: (a: AudienceDef) => void }) {
  const st = audience.students ?? { mode: "selected" as const, filters: {}, selectedIds: [], excludedIds: [] };
  const f = st.filters;
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState("name");
  const [q, setQ] = useState(f.q || "");
  const params = new URLSearchParams();
  for (const k of ["consulate", "university", "intake", "visaStatus", "waitingListCategory"] as const) if (f[k]?.length) params.set(k, f[k]!.join("|"));
  for (const k of ["registeredFrom", "registeredTo", "dateField", "dateFrom", "dateTo", "q"] as const) if (f[k]) params.set(k, f[k] as string);
  params.set("page", String(page)); params.set("sort", sort); params.set("facets", "1");
  const { data, loading, error } = useApi<StudentsRes>(`/api/admin/email/audience/students?${params.toString()}`);
  const sel = new Set(st.selectedIds ?? []);
  const exc = new Set(st.excludedIds ?? []);
  const checked = (id: string) => (st.mode === "all_matching" ? !exc.has(id) : sel.has(id));
  const set = (patch: Partial<typeof st>) => onChange({ ...audience, students: { ...st, ...patch } });
  const setFilters = (patch: Partial<typeof f>) => { setPage(1); set({ filters: { ...f, ...patch } }); };

  function toggle(id: string, on: boolean) {
    if (st.mode === "all_matching") { const e = new Set(exc); on ? e.delete(id) : e.add(id); set({ excludedIds: [...e] }); }
    else { const s = new Set(sel); on ? s.add(id) : s.delete(id); set({ selectedIds: [...s] }); }
  }
  function togglePage(on: boolean) {
    if (!data) return;
    if (st.mode === "all_matching") { const e = new Set(exc); data.items.forEach((r) => (on ? e.delete(r.id) : e.add(r.id))); set({ excludedIds: [...e] }); }
    else { const s = new Set(sel); data.items.forEach((r) => (on ? s.add(r.id) : s.delete(r.id))); set({ selectedIds: [...s] }); }
  }
  const allOnPage = !!data?.items.length && data.items.every((r) => checked(r.id));
  const selectedCount = st.mode === "all_matching" ? Math.max(0, (data?.total ?? 0) - exc.size) : sel.size;
  const fac = data?.facets;
  const active = (f.consulate?.length || 0) + (f.university?.length || 0) + (f.intake?.length || 0) + (f.visaStatus?.length || 0) + (f.waitingListCategory?.length || 0) + (f.registeredFrom || f.registeredTo ? 1 : 0) + (f.dateField ? 1 : 0);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <MultiPick label="Embassy" options={(fac?.embassies ?? []).map((v) => ({ v, l: v }))} value={f.consulate ?? []} onChange={(v) => setFilters({ consulate: v })} />
        <MultiPick label="University" options={(fac?.universities ?? []).map((v) => ({ v, l: v }))} value={f.university ?? []} onChange={(v) => setFilters({ university: v })} />
        <MultiPick label="Intake" options={(fac?.intakes ?? []).map((v) => ({ v, l: v }))} value={f.intake ?? []} onChange={(v) => setFilters({ intake: v })} />
        <MultiPick label="Visa status" options={VISA_STATUSES.map(([v, l]) => ({ v, l }))} value={f.visaStatus ?? []} onChange={(v) => setFilters({ visaStatus: v as any })} />
        <MultiPick label="Waiting list category" options={(fac?.categories ?? []).map((v) => ({ v, l: v }))} value={f.waitingListCategory ?? []} onChange={(v) => setFilters({ waitingListCategory: v })} />
        <select aria-label="Date field" value={f.dateField ?? ""} onChange={(e) => setFilters({ dateField: (e.target.value || undefined) as any })} className={field}>
          <option value="">Any date</option>{DATE_FIELDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        {f.dateField && (
          <>
            <input type="date" aria-label="From" value={f.dateFrom ?? ""} onChange={(e) => setFilters({ dateFrom: e.target.value || undefined })} className={field} />
            <input type="date" aria-label="To" value={f.dateTo ?? ""} onChange={(e) => setFilters({ dateTo: e.target.value || undefined })} className={field} />
          </>
        )}
        {active > 0 && <button type="button" className="text-xs text-mute underline" onClick={() => { setPage(1); set({ filters: {} }); setQ(""); }}>Clear filters</button>}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); setFilters({ q: q.trim() || undefined }); }} className="flex gap-1.5">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or tracking ID" aria-label="Search students" className={`${field} flex-1`} />
        <select aria-label="Sort by" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} className={field}><option value="name">Name</option><option value="createdAt">Newest</option><option value="university">University</option><option value="consulate">Embassy</option><option value="visaStatus">Status</option></select>
        <Button size="sm" type="submit" variant="secondary">Search</Button>
      </form>

      {error && <Notice tone="error">{error.message}</Notice>}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <span><strong className="tabular-nums">{selectedCount.toLocaleString("en-US")}</strong> selected{data ? <span className="text-mute"> · {data.total.toLocaleString("en-US")} match</span> : null}</span>
        <span className="flex gap-1.5">
          {data && data.total > 0 && st.mode !== "all_matching" && <Button size="sm" variant="outline" onClick={() => set({ mode: "all_matching", excludedIds: [] })}>Select all {data.total.toLocaleString("en-US")} matching</Button>}
          {(selectedCount > 0 || st.mode === "all_matching") && <Button size="sm" variant="ghost" onClick={() => set({ mode: "selected", selectedIds: [], excludedIds: [] })}>Clear selection</Button>}
        </span>
      </div>
      {st.mode === "all_matching" && <p className="rounded-lg bg-paper-sunk px-2.5 py-1.5 text-[12px] text-mute">All students matching these filters are included, now and when you send. Untick rows to exclude individuals.</p>}

      <div className={`overflow-x-auto rounded-lg border border-line ${loading ? "opacity-60" : ""}`}>
        <table className="w-full min-w-[640px] text-left text-[12px]">
          <thead className="bg-paper-sunk text-mute"><tr>
            <th className="w-8 px-2 py-1.5"><input type="checkbox" aria-label="Select this page" checked={allOnPage} onChange={(e) => togglePage(e.target.checked)} /></th>
            <th className="px-1 py-1.5 font-medium">Name</th><th className="px-1 py-1.5 font-medium">University</th><th className="px-1 py-1.5 font-medium">Intake</th><th className="px-1 py-1.5 font-medium">Embassy</th><th className="px-1 py-1.5 font-medium">Status</th><th className="px-1 py-1.5 font-medium">Mailing consent</th>
          </tr></thead>
          <tbody>
            {!data && <tr><td colSpan={7} className="p-3"><Skeleton className="h-24 w-full" /></td></tr>}
            {data?.items.map((r) => (
              <tr key={r.id} className="h-9 border-t border-line">
                <td className="px-2"><input type="checkbox" aria-label={`Select ${r.name}`} checked={checked(r.id)} onChange={(e) => toggle(r.id, e.target.checked)} /></td>
                <td className="max-w-[160px] px-1"><span className="block truncate font-medium">{r.name}</span><span className="block truncate text-mute">{r.email}</span></td>
                <td className="max-w-[150px] truncate px-1">{r.university || "–"}</td><td className="px-1">{r.intake || "–"}</td><td className="px-1">{r.embassy}</td>
                <td className="px-1">{VISA_STATUSES.find(([v]) => v === r.visaStatus)?.[1] ?? r.visaStatus}</td>
                <td className={`px-1 font-medium ${CONSENT_CLS[r.consent]}`}>{CONSENT_LABEL[r.consent]}</td>
              </tr>
            ))}
            {data && !data.items.length && <tr><td colSpan={7} className="px-3 py-6 text-center text-mute">No students match these filters.</td></tr>}
          </tbody>
        </table>
      </div>
      {data && (
        <div className="flex items-center justify-end gap-2 text-xs text-mute">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          Page {page} of {Math.max(1, Math.ceil(data.total / data.size))}
          <Button size="sm" variant="outline" disabled={page * data.size >= data.total} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
      <label className="flex items-start gap-2 rounded-lg border border-line p-2.5 text-[12px]">
        <input type="checkbox" className="mt-0.5" checked={!!audience.consent.students} onChange={(e) => onChange({ ...audience, consent: { ...audience.consent, students: e.target.checked } })} />
        <span><strong>Consent confirmation.</strong> Tracking a student is not permission to send marketing email. Tick this only if the selected students agreed to receive study updates by email. Unsubscribed and suppressed addresses are always excluded.</span>
      </label>
    </div>
  );
}

function SubscribersPanel({ audience, onChange }: { audience: AudienceDef; onChange: (a: AudienceDef) => void }) {
  const s = audience.subscribers;
  const mode = s?.mode ?? "";
  return (
    <div className="space-y-2.5">
      <p className="text-[13px] text-mute">People who opted in to email updates (status Subscribed).</p>
      <div className="flex flex-wrap gap-1.5">
        {([["", "None"], ["all", "All subscribers"], ["recent", "Recently joined"]] as const).map(([v, l]) => (
          <button key={v} type="button" aria-pressed={mode === v} onClick={() => onChange({ ...audience, subscribers: v ? { mode: v, recentDays: v === "recent" ? s?.recentDays ?? 30 : undefined } : undefined })} className={`rounded-lg border px-3 py-1.5 text-[13px] font-medium ${mode === v ? "border-ink-800 bg-ink-800 text-paper-raised" : "border-line-strong hover:bg-[rgb(var(--hover))]"}`}>{l}</button>
        ))}
      </div>
      {mode === "recent" && (
        <label className="flex items-center gap-2 text-[13px]">Joined in the last
          <input type="number" min={1} max={365} value={s?.recentDays ?? 30} onChange={(e) => onChange({ ...audience, subscribers: { mode: "recent", recentDays: Math.min(365, Math.max(1, Number(e.target.value) || 30)) } })} className={`${field} w-20`} /> days
        </label>
      )}
    </div>
  );
}

function ManualPanel({ audience, onChange }: { audience: AudienceDef; onChange: (a: AudienceDef) => void }) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<{ valid: string[]; invalid: string[]; duplicates: number; suppressed: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const current = audience.manual?.emails ?? [];

  async function check() {
    setBusy(true);
    try { setResult(await apiFetch("/api/admin/email/audience/emails", jsonInit("POST", { text }))); } finally { setBusy(false); }
  }
  function add() {
    if (!result) return;
    const set = new Set(current);
    result.valid.forEach((e) => set.add(e));
    onChange({ ...audience, manual: { emails: [...set].slice(0, 5000) } });
    setText(""); setResult(null);
  }
  return (
    <div className="space-y-2.5">
      <textarea value={text} onChange={(e) => { setText(e.target.value); setResult(null); }} rows={4} placeholder="Paste email addresses separated by commas, semicolons, spaces or new lines" aria-label="Email addresses" className={`${field} w-full`} />
      <div className="flex gap-2"><Button size="sm" variant="secondary" loading={busy} disabled={!text.trim()} onClick={check}>Validate</Button>{result && result.valid.length > 0 && <Button size="sm" onClick={add}>Add {result.valid.length} {result.valid.length === 1 ? "address" : "addresses"}</Button>}</div>
      {result && (
        <div className="space-y-1 text-[12px]">
          <p><span className="font-semibold text-green-700">{result.valid.length}</span> valid · <span className="font-semibold text-red-700">{result.invalid.length}</span> invalid · <span className="font-semibold">{result.duplicates}</span> duplicates removed · <span className="font-semibold text-red-700">{result.suppressed.length}</span> suppressed</p>
          {result.invalid.length > 0 && <p className="text-red-700">Invalid: {result.invalid.slice(0, 8).join(", ")}{result.invalid.length > 8 ? "…" : ""}</p>}
        </div>
      )}
      {current.length > 0 && (
        <div>
          <p className="mb-1 text-[12px] text-mute">{current.length.toLocaleString("en-US")} manual recipients</p>
          <div className="flex max-h-24 flex-wrap gap-1 overflow-auto">
            {current.slice(0, 80).map((e) => <span key={e} className="inline-flex items-center gap-1 rounded-md border border-line px-1.5 py-0.5 text-[11px]">{e}<button type="button" aria-label={`Remove ${e}`} onClick={() => onChange({ ...audience, manual: { emails: current.filter((x) => x !== e) } })} className="text-mute hover:text-red-600"><Icon name="close" size={11} /></button></span>)}
            {current.length > 80 && <span className="text-[11px] text-mute">+{current.length - 80} more</span>}
          </div>
          <button type="button" className="mt-1 text-xs text-mute underline" onClick={() => onChange({ ...audience, manual: undefined })}>Remove all</button>
        </div>
      )}
      <label className="flex items-start gap-2 rounded-lg border border-line p-2.5 text-[12px]">
        <input type="checkbox" className="mt-0.5" checked={!!audience.consent.manual} onChange={(e) => onChange({ ...audience, consent: { ...audience.consent, manual: e.target.checked } })} />
        <span><strong>Consent confirmation.</strong> I confirm these people agreed to receive email from us. Addresses that unsubscribed before are never re-subscribed.</span>
      </label>
    </div>
  );
}

const TABS = [["students", "Tracked students"], ["subscribers", "Subscribers"], ["manual", "Manual"], ["imports", "Import file"]] as const;

export default function AudiencePicker({ audience, onChange }: { audience: AudienceDef; onChange: (a: AudienceDef) => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("students");
  const [summary, setSummary] = useState<(AudienceSummary & { maxRecipients: number }) | null>(null);
  const [counting, setCounting] = useState(false);
  const [err, setErr] = useState("");
  const key = useMemo(() => JSON.stringify(audience), [audience]);

  useDebouncedEffect(() => {
    let alive = true;
    setCounting(true);
    apiFetch<{ summary: AudienceSummary; maxRecipients: number }>("/api/admin/email/audience/preview", jsonInit("POST", { audience }))
      .then((r) => { if (alive) { setSummary({ ...r.summary, maxRecipients: r.maxRecipients }); setErr(""); } })
      .catch((e) => alive && setErr(e?.message || "Could not count recipients."))
      .finally(() => alive && setCounting(false));
    return () => { alive = false; };
  }, [key], 500);

  const used = { students: !!audience.students && ((audience.students.selectedIds?.length ?? 0) > 0 || audience.students.mode === "all_matching"), subscribers: !!audience.subscribers, manual: (audience.manual?.emails.length ?? 0) > 0, imports: (audience.imports?.importIds.length ?? 0) > 0 };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
      <div className="min-w-0 rounded-xl border border-line bg-paper-raised p-3 sm:p-4">
        <div role="tablist" aria-label="Audience sources" className="mb-3 flex gap-1 overflow-x-auto border-b border-line">
          {TABS.map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)} className={`-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-[13px] font-medium ${tab === k ? "border-ink-900 text-ink-900" : "border-transparent text-mute hover:text-ink-800"}`}>
              {l}{used[k] && <span className="h-1.5 w-1.5 rounded-full bg-green-600" aria-label="in use" />}
            </button>
          ))}
        </div>
        {tab === "students" && <StudentsPanel audience={audience} onChange={onChange} />}
        {tab === "subscribers" && <SubscribersPanel audience={audience} onChange={onChange} />}
        {tab === "manual" && <ManualPanel audience={audience} onChange={onChange} />}
        {tab === "imports" && (
          <>
            <ImportWizard importIds={audience.imports?.importIds ?? []} onChange={(ids) => onChange({ ...audience, imports: ids.length ? { importIds: ids } : undefined })} />
            <label className="mt-3 flex items-start gap-2 rounded-lg border border-line p-2.5 text-[12px]">
              <input type="checkbox" className="mt-0.5" checked={!!audience.consent.imports} onChange={(e) => onChange({ ...audience, consent: { ...audience.consent, imports: e.target.checked } })} />
              <span><strong>Consent confirmation.</strong> I confirm everyone in the selected imports agreed to receive email from us. Importing never re-subscribes anyone who unsubscribed.</span>
            </label>
          </>
        )}
      </div>

      <aside aria-label="Audience summary" className="h-fit rounded-xl border border-line bg-paper-raised p-3.5 lg:sticky lg:top-3">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-mute">Eligible recipients</p>
        <p className={`mt-1 text-[30px] font-bold leading-none tabular-nums ${counting ? "opacity-50" : ""}`} aria-live="polite">{summary ? summary.eligible.toLocaleString("en-US") : "–"}</p>
        {err && <p className="mt-2 text-xs text-red-700">{err}</p>}
        {summary && (
          <dl className="mt-3 space-y-1 text-[12px]">
            {([["Selected in total", summary.candidates], ["Duplicates removed", summary.duplicatesRemoved], ["Invalid addresses", summary.invalid], ["Suppressed", summary.suppressed], ["Unsubscribed", summary.unsubscribed], ["Consent pending", summary.consentPending]] as const).map(([l, n]) => (
              <div key={l} className="flex justify-between gap-2"><dt className="text-mute">{l}</dt><dd className="font-medium tabular-nums">{n.toLocaleString("en-US")}</dd></div>
            ))}
          </dl>
        )}
        {summary && summary.eligible > summary.maxRecipients && <div className="mt-3"><Notice tone="error">Over the limit of {summary.maxRecipients.toLocaleString("en-US")} recipients per campaign.</Notice></div>}
        {summary && summary.consentPending > 0 && <p className="mt-3 text-[11px] leading-snug text-mute">Consent-pending people are excluded until they are subscribed or you confirm consent for that source.</p>}
      </aside>
    </div>
  );
}
