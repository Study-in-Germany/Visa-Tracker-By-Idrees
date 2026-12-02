"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import PageHeader from "@/components/ui/PageHeader";
import Button from "@/components/ui/Button";
import { ErrorState, Notice, Skeleton } from "@/components/ui/States";
import { Kpi } from "@/components/admin/parts";
import HeaderFilters, { FilterGroup } from "@/components/admin/email/HeaderFilters";
import { fmtDateTime } from "@/components/admin/email/shared";
import { invalidateApi, useApi } from "@/hooks/useApi";
import { apiFetch, jsonInit } from "@/lib/api";

type Sub = { id: string; email: string; name: string | null; status: string; consentSource: string | null; consentAt: string | null; unsubscribedAt: string | null; createdAt: string };
type Supp = { id: string; email: string; reason: string; note: string | null; createdAt: string };
const inputCls = "rounded-lg border border-line-strong bg-paper-raised px-2.5 py-1.5 text-[13px]";

function AudienceInner() {
  const [view, setView] = useState<"subscribers" | "suppressed">("subscribers");
  const [status, setStatus] = useState("");
  const term = (useSearchParams().get("q") ?? "").trim();
  const [page, setPage] = useState(1);
  const { data, error, reload } = useApi<{ items: (Sub & Supp)[]; total: number; page: number; size: number }>(`/api/admin/email/audience/subscribers?view=${view}&status=${status}&q=${encodeURIComponent(term)}&page=${page}`);
  const overview = useApi<{ totalSubscribers: number; unsubscribed: number; suppressed: number }>("/api/admin/email/overview");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [source, setSource] = useState("");
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function submit(action: "subscribe" | "suppress") {
    try {
      await apiFetch("/api/admin/email/audience/subscribers", jsonInit("POST", { action, email, name: name || undefined, consentSource: source || undefined }));
      invalidateApi("/api/admin/email");
      setMsg({ tone: "success", text: action === "subscribe" ? "Subscriber added." : "Address suppressed. It will never be emailed again." });
      setEmail(""); setName(""); setSource("");
      reload();
    } catch (e: any) { setMsg({ tone: "error", text: e?.message || "That did not work." }); }
  }

  return (
    <>
      <PageHeader title="Audience" />
      {view === "subscribers" && (
        <HeaderFilters value={{ status }} empty={{ status: "" }} activeCount={status ? 1 : 0} onApply={(v) => { setStatus(v.status); setPage(1); }}>
          {(d, set) => <FilterGroup label="Status" value={d.status} onChange={(v) => set({ status: v })} options={[{ v: "", l: "All" }, { v: "SUBSCRIBED", l: "Subscribed" }, { v: "UNSUBSCRIBED", l: "Unsubscribed" }, { v: "PENDING", l: "Pending" }]} />}
        </HeaderFilters>
      )}
      <section className="mb-4 grid grid-cols-3 gap-2.5" aria-label="Audience summary">
        <Kpi icon="users" label="Subscribed" value={overview.data?.totalSubscribers} tone="green" />
        <Kpi icon="logout" label="Unsubscribed" value={overview.data?.unsubscribed} />
        <Kpi icon="shield" label="Suppressed" value={overview.data?.suppressed} tone="red" />
      </section>
      {msg && <div className="mb-3" role="status"><Notice tone={msg.tone}>{msg.text}</Notice></div>}

      <section className="card mb-4 p-3.5">
        <h2 className="text-[13px] font-semibold">Add a subscriber or suppress an address</h2>
        <p className="mt-0.5 text-xs text-mute">Only add people who agreed to receive email. A consent source is required and recorded. Unsubscribed or suppressed addresses can not be re-subscribed here.</p>
        <div className="mt-2.5 grid gap-2 sm:grid-cols-[1.3fr_1fr_1.3fr_auto_auto]">
          <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="Email address" aria-label="Email address" className={inputCls} />
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name (optional)" aria-label="Name" className={inputCls} />
          <input value={source} onChange={(e) => setSource(e.target.value)} placeholder="Consent source, e.g. website form" aria-label="Consent source" className={inputCls} />
          <Button size="sm" disabled={!email || source.trim().length < 3} onClick={() => submit("subscribe")}>Add subscriber</Button>
          <Button size="sm" variant="outline" disabled={!email} onClick={() => submit("suppress")}>Suppress</Button>
        </div>
      </section>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="List" className="flex gap-1">
          {([["subscribers", "Subscribers"], ["suppressed", "Suppression list"]] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={view === k} type="button" onClick={() => { setView(k); setPage(1); }} className={`rounded-lg px-3 py-1.5 text-[13px] font-medium ${view === k ? "bg-ink-900 text-paper-raised dark:bg-white dark:text-black" : "border border-line-strong"}`}>{l}</button>)}
        </div>
      </div>

      {error && !data ? <div className="card"><ErrorState error={error} onRetry={reload} /></div> : !data ? <Skeleton className="h-48 w-full" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-[13px]">
            <thead className="border-b border-line bg-paper-sunk text-[11px] uppercase tracking-wide text-mute"><tr>{(view === "subscribers" ? ["Email", "Status", "Consent source", "Consent date", "Joined"] : ["Email", "Reason", "Note", "Added"]).map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {data.items.map((r) => view === "subscribers" ? (
                <tr key={r.id} className="h-11 border-b border-line last:border-0"><td className="max-w-[240px] px-3"><span className="block truncate font-medium">{r.name || r.email}</span>{r.name && <span className="block truncate text-xs text-mute">{r.email}</span>}</td><td className="px-3">{r.status === "SUBSCRIBED" ? <span className="text-green-700">Subscribed</span> : r.status === "UNSUBSCRIBED" ? <span className="text-red-700">Unsubscribed</span> : <span className="text-amber-700">Pending</span>}</td><td className="px-3 text-mute">{r.consentSource || "–"}</td><td className="whitespace-nowrap px-3 text-mute">{r.consentAt ? fmtDateTime(r.consentAt) : "–"}</td><td className="whitespace-nowrap px-3 text-mute">{fmtDateTime(r.createdAt)}</td></tr>
              ) : (
                <tr key={r.id} className="h-11 border-b border-line last:border-0"><td className="px-3 font-medium">{r.email}</td><td className="px-3">{r.reason.replace(/_/g, " ").toLowerCase()}</td><td className="max-w-[260px] truncate px-3 text-mute">{r.note || "–"}</td><td className="whitespace-nowrap px-3 text-mute">{fmtDateTime(r.createdAt)}</td></tr>
              ))}
              {!data.items.length && <tr><td colSpan={5} className="px-3 py-8 text-center text-mute">Nothing here yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {data && data.total > data.size && (
        <div className="mt-3 flex items-center justify-end gap-2 text-xs text-mute"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>Page {page} of {Math.ceil(data.total / data.size)}<Button size="sm" variant="outline" disabled={page * data.size >= data.total} onClick={() => setPage((p) => p + 1)}>Next</Button></div>
      )}
    </>
  );
}

export default function AudiencePage() {
  return <Suspense fallback={null}><AudienceInner /></Suspense>;
}
