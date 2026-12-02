"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { EmptyState, ErrorState, Notice, Skeleton } from "@/components/ui/States";
import { invalidateApi, useApi } from "@/hooks/useApi";
import { apiFetch, jsonInit } from "@/lib/api";
import { fmtDateTime, Progress, StatusPill, STATUS_META } from "./shared";

type Row = { id: string; name: string; subject: string; status: string; recipientCount: number; scheduledAt: string | null; createdAt: string; audience: string; progress: number; accepted: number; failed: number; pausedReason: string | null };
type Res = { items: Row[]; total: number; page: number; size: number };

/** Campaign management table. Server-paginated; actions map one-to-one onto backend operations. */
export default function CampaignTable({ pageSize = 15, timezone, q = "", status = "" }: { pageSize?: number; timezone?: string; /** Search text from the header search box. */ q?: string; status?: string }) {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [cancel, setCancel] = useState<Row | null>(null);
  useEffect(() => setPage(1), [q, status]);
  const url = `/api/admin/email/campaigns?page=${page}&size=${pageSize}&status=${status}&q=${encodeURIComponent(q.trim())}`;
  const { data, error, loading, reload } = useApi<Res>(url);

  async function act(id: string, action: string, ok: string) {
    try {
      const r = await apiFetch<{ id?: string }>(`/api/admin/email/campaigns/${id}/action`, jsonInit("POST", { action }));
      invalidateApi("/api/admin/email");
      setMsg({ tone: "success", text: ok });
      if (action === "duplicate" && r.id) router.push(`/admin/email/compose?id=${r.id}`);
      else reload();
    } catch (e: any) {
      setMsg({ tone: "error", text: e?.message || "That did not work." });
    }
  }

  return (
    <div className="space-y-3">
      {msg && <div role="status"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      {loading && !data ? <Skeleton className="h-48 w-full" /> : error && !data ? <ErrorState error={error} onRetry={reload} /> : !data?.items.length ? (
        <div className="card"><EmptyState title="No campaigns yet" hint="Create a broadcast to email students who opted in." action={<Link href="/admin/email/compose" className="btn-primary">Create Broadcast</Link>} /></div>
      ) : (
        <div className={`card overflow-x-auto ${loading ? "opacity-70" : ""}`}>
          <table className="w-full min-w-[860px] text-left text-[13px]">
            <thead className="border-b border-line bg-paper-sunk text-[11px] uppercase tracking-wide text-mute"><tr>
              {["Campaign", "Audience", "Recipients", "Status", "Created", "Scheduled", "Progress", ""].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}
            </tr></thead>
            <tbody>
              {data.items.map((r) => (
                <tr key={r.id} className="h-12 border-b border-line last:border-0">
                  <td className="max-w-[240px] px-3"><Link href={r.status === "DRAFT" ? `/admin/email/compose?id=${r.id}` : `/admin/email/campaigns/${r.id}`} className="block truncate font-semibold hover:underline">{r.name}</Link><span className="block truncate text-xs text-mute">{r.subject || "No subject"}</span></td>
                  <td className="max-w-[140px] truncate px-3 text-mute">{r.audience}</td>
                  <td className="px-3 tabular-nums">{r.recipientCount ? r.recipientCount.toLocaleString("en-US") : "–"}</td>
                  <td className="px-3"><StatusPill status={r.status} />{r.pausedReason && <span className="mt-0.5 block max-w-[180px] truncate text-[11px] text-amber-700" title={r.pausedReason}>{r.pausedReason}</span>}</td>
                  <td className="whitespace-nowrap px-3 text-mute">{fmtDateTime(r.createdAt, timezone)}</td>
                  <td className="whitespace-nowrap px-3 text-mute">{r.scheduledAt ? fmtDateTime(r.scheduledAt, timezone) : "–"}</td>
                  <td className="px-3">{r.recipientCount ? <Progress value={r.progress} tone={r.failed ? "bg-amber-600" : "bg-ink-800"} /> : <span className="text-mute">–</span>}</td>
                  <td className="px-2 text-right">
                    <div className="flex justify-end gap-0.5 whitespace-nowrap">
                      {r.status === "DRAFT" && <Link href={`/admin/email/compose?id=${r.id}`} className="rounded-md px-2 py-1 text-xs font-medium hover:bg-paper-sunk">Edit</Link>}
                      {r.status !== "DRAFT" && <Link href={`/admin/email/campaigns/${r.id}`} className="rounded-md px-2 py-1 text-xs font-medium hover:bg-paper-sunk">Results</Link>}
                      {r.status === "PAUSED" && <button type="button" className="rounded-md px-2 py-1 text-xs font-medium hover:bg-paper-sunk" onClick={() => act(r.id, "resume", "Campaign resumed.")}>Resume</button>}
                      {["QUEUED", "SENDING", "PAUSED", "SCHEDULED"].includes(r.status) && <button type="button" className="rounded-md px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 dark:hover:bg-red-500/10" onClick={() => setCancel(r)}>Cancel</button>}
                      <button type="button" className="rounded-md px-2 py-1 text-xs font-medium hover:bg-paper-sunk" onClick={() => act(r.id, "duplicate", "Campaign duplicated.")}>Duplicate</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && data.total > data.size && (
        <div className="flex items-center justify-end gap-2 text-xs text-mute">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          Page {page} of {Math.ceil(data.total / data.size)}
          <Button size="sm" variant="outline" disabled={page * data.size >= data.total} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}

      <ConfirmDialog open={!!cancel} onClose={() => setCancel(null)} title="Cancel this campaign?" message={cancel ? <>Pending deliveries for “{cancel.name}” will be cancelled. Messages already accepted by the mail server can not be recalled.</> : ""} confirmLabel="Cancel pending deliveries" onConfirm={async () => { if (cancel) await act(cancel.id, "cancel", "Campaign cancelled."); }} />
    </div>
  );
}
