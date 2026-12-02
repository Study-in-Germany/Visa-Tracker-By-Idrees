"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import PageHeader from "@/components/ui/PageHeader";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { ErrorState, Notice, Skeleton } from "@/components/ui/States";
import { Section } from "@/components/admin/parts";
import { fmtDateTime, Progress, StatusPill } from "@/components/admin/email/shared";
import { invalidateApi, useApi } from "@/hooks/useApi";
import { apiFetch, jsonInit } from "@/lib/api";
import { sanitizeDoc } from "@/lib/broadcast/blocks";
import { SAMPLE_RECIPIENT } from "@/lib/broadcast/personalize";
import { renderEmailHtml } from "@/lib/broadcast/render";

type Detail = {
  campaign: { id: string; name: string; subject: string; previewText: string | null; status: string; recipientCount: number; scheduledAt: string | null; startedAt: string | null; completedAt: string | null; createdAt: string; snapshotAt: string | null; pausedReason: string | null; content: unknown; trackClicks: boolean; senderIdentity: { fromName: string; fromEmail: string } | null; locked: boolean };
  stats: { total: number; byStatus: Record<string, number>; accepted: number; failed: number; pending: number; skipped: number; uncertain: number; clicks: number; unsubscribes: number; bounced: number; progress: number };
  events: { type: string; detail: string | null; createdAt: string }[];
};
type Recips = { items: { id: string; email: string; name: string | null; source: string; status: string; attempts: number; lastError: string | null; sentAt: string | null }[]; total: number; page: number; size: number };

const R_LABEL: Record<string, string> = { PENDING: "Pending", PROCESSING: "Sending", ACCEPTED: "Accepted by server", DEFERRED: "Deferred, will retry", BOUNCED: "Bounced", FAILED: "Failed", SKIPPED: "Skipped", CANCELLED: "Cancelled", UNCERTAIN: "Uncertain" };

export default function CampaignDetailPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const { data, error, reload } = useApi<Detail>(`/api/admin/email/campaigns/${params.id}`);
  const settings = useApi<{ limits: { timezone: string } }>("/api/admin/email/settings");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const recips = useApi<Recips>(`/api/admin/email/campaigns/${params.id}/recipients?page=${page}&status=${status}`);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [confirm, setConfirm] = useState<null | "cancel" | "unschedule">(null);
  const tz = settings.data?.limits.timezone;
  const live = data?.campaign.status === "SENDING" || data?.campaign.status === "QUEUED";

  // While sending, refresh progress and nudge the worker. Sending itself continues without this page (cron / worker).
  useEffect(() => {
    if (!live) return;
    const poll = setInterval(() => { invalidateApi(`/api/admin/email/campaigns/${params.id}`); }, 5000);
    const tick = setInterval(() => { void apiFetch("/api/admin/email/worker", { method: "POST" }).catch(() => undefined); }, 25_000);
    return () => { clearInterval(poll); clearInterval(tick); };
  }, [live, params.id]);

  const html = useMemo(() => {
    if (!data) return "";
    return renderEmailHtml(sanitizeDoc(data.campaign.content), { recipient: SAMPLE_RECIPIENT, previewText: data.campaign.previewText || "", unsubscribeUrl: "#", preferencesUrl: "#", siteUrl: "#", preview: true });
  }, [data]);

  async function act(action: string, ok: string) {
    try {
      const r = await apiFetch<{ id?: string }>(`/api/admin/email/campaigns/${params.id}/action`, jsonInit("POST", { action }));
      invalidateApi("/api/admin/email");
      if (action === "duplicate" && r.id) return router.push(`/admin/email/compose?id=${r.id}`);
      if (action === "unschedule") return router.push(`/admin/email/compose?id=${params.id}`);
      setMsg({ tone: "success", text: ok });
      reload();
    } catch (e: any) {
      setMsg({ tone: "error", text: e?.message || "That did not work." });
    }
  }

  if (error && !data) return <div className="card"><ErrorState error={error} onRetry={reload} /></div>;
  if (!data) return <Skeleton className="h-64 w-full" />;
  const c = data.campaign;
  const s = data.stats;
  const tiles: [string, number, string?][] = [["Recipients", c.recipientCount], ["Accepted by server", s.accepted, "SMTP acceptance, not confirmed inbox delivery"], ["Pending", s.pending], ["Failed", s.failed], ["Skipped", s.skipped, "Unsubscribed or suppressed before sending"], ["Uncertain", s.uncertain, "Not resent automatically"], ["Unsubscribed", s.unsubscribes]];
  if (c.trackClicks) tiles.push(["Link clicks", s.clicks, "Includes security scanners; not proof of human engagement"]);

  return (
    <>
      <PageHeader title={c.name} actions={
        <>
          {c.status === "PAUSED" && <Button size="sm" onClick={() => act("resume", "Campaign resumed.")}>Resume</Button>}
          {["QUEUED", "SENDING"].includes(c.status) && <Button size="sm" variant="secondary" onClick={() => act("pause", "Campaign paused.")}>Pause</Button>}
          {c.status === "SCHEDULED" && <Button size="sm" variant="secondary" onClick={() => setConfirm("unschedule")}>Cancel schedule &amp; edit</Button>}
          {["QUEUED", "SENDING", "PAUSED", "SCHEDULED"].includes(c.status) && <Button size="sm" variant="danger" onClick={() => setConfirm("cancel")}>Cancel pending</Button>}
          <Button size="sm" variant="outline" onClick={() => act("duplicate", "")}>Duplicate</Button>
        </>
      } />
      {msg && <div className="mb-3" role="status"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      {c.pausedReason && c.status === "PAUSED" && <div className="mb-3"><Notice tone="error">{c.pausedReason}</Notice></div>}

      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
        <StatusPill status={c.status} />
        <span className="text-mute">From {c.senderIdentity ? `${c.senderIdentity.fromName} <${c.senderIdentity.fromEmail}>` : "–"}</span>
        <span className="text-mute">Created {fmtDateTime(c.createdAt, tz)}</span>
        {c.scheduledAt && <span className="text-mute">Scheduled {fmtDateTime(c.scheduledAt, tz)}</span>}
        {c.startedAt && <span className="text-mute">Started {fmtDateTime(c.startedAt, tz)}</span>}
        {c.completedAt && <span className="text-mute">Finished {fmtDateTime(c.completedAt, tz)}</span>}
        <span className="ml-auto"><Progress value={s.progress} /></span>
      </div>

      <section aria-label="Results" className="mb-4 grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {tiles.map(([l, n, hint]) => (
          <div key={l} className="card p-3" title={hint}>
            <p className="text-[22px] font-bold leading-none tabular-nums">{n.toLocaleString("en-US")}</p>
            <p className="mt-1 text-[11px] font-medium uppercase tracking-wider text-mute">{l}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-4 xl:grid-cols-[1fr_420px]">
        <Section title="Recipients" flush action={
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Filter by status" className="rounded-lg border border-line-strong bg-paper-raised px-2 py-1 text-xs"><option value="">All</option>{Object.entries(R_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        }>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-[12px]">
              <thead className="bg-paper-sunk text-mute"><tr><th className="px-3 py-1.5 font-medium">Recipient</th><th className="px-2 py-1.5 font-medium">Source</th><th className="px-2 py-1.5 font-medium">Status</th><th className="px-2 py-1.5 font-medium">Sent</th></tr></thead>
              <tbody>
                {recips.data?.items.map((r) => (
                  <tr key={r.id} className="h-10 border-t border-line">
                    <td className="max-w-[220px] px-3"><span className="block truncate font-medium">{r.name || r.email}</span>{r.name && <span className="block truncate text-mute">{r.email}</span>}</td>
                    <td className="px-2 text-mute">{r.source}</td>
                    <td className="px-2">{R_LABEL[r.status] ?? r.status}{r.lastError && <span className="block max-w-[200px] truncate text-[11px] text-red-700" title={r.lastError}>{r.lastError}</span>}</td>
                    <td className="whitespace-nowrap px-2 text-mute">{r.sentAt ? fmtDateTime(r.sentAt, tz) : "–"}</td>
                  </tr>
                ))}
                {recips.data && !recips.data.items.length && <tr><td colSpan={4} className="px-3 py-6 text-center text-mute">No recipients.</td></tr>}
              </tbody>
            </table>
          </div>
          {recips.data && recips.data.total > recips.data.size && (
            <div className="flex items-center justify-end gap-2 border-t border-line p-2 text-xs text-mute">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>Page {page} of {Math.ceil(recips.data.total / recips.data.size)}
              <Button size="sm" variant="outline" disabled={page * recips.data.size >= recips.data.total} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          )}
        </Section>

        <div className="space-y-4">
          <Section title="Content snapshot" hint={c.snapshotAt ? `Frozen ${fmtDateTime(c.snapshotAt, tz)}` : "Editable draft"}>
            <p className="mb-2 text-[13px]"><strong>{c.subject}</strong></p>
            <div className="overflow-hidden rounded-lg border border-line bg-white"><iframe title="Campaign content" sandbox="" srcDoc={html} className="block h-[420px] w-full border-0" /></div>
            {c.locked && <p className="mt-2 text-[11px] text-mute">Sent and queued campaigns keep this content permanently. Duplicate the campaign to change it.</p>}
          </Section>
          {data.events.length > 0 && (
            <Section title="Notable events">
              <ul className="space-y-1.5 text-[12px]">{data.events.map((e, i) => <li key={i}><span className="font-semibold">{e.type.replace(/_/g, " ").toLowerCase()}</span> <span className="text-mute">{fmtDateTime(e.createdAt, tz)}</span>{e.detail && <span className="block truncate text-mute">{e.detail}</span>}</li>)}</ul>
            </Section>
          )}
        </div>
      </div>

      <ConfirmDialog open={confirm === "cancel"} onClose={() => setConfirm(null)} title="Cancel pending deliveries?" message="Messages already accepted by the mail server can not be recalled. Everything still waiting will be cancelled." confirmLabel="Cancel pending" onConfirm={() => act("cancel", "Pending deliveries cancelled.")} />
      <ConfirmDialog open={confirm === "unschedule"} onClose={() => setConfirm(null)} title="Cancel the schedule?" tone="primary" message="The campaign returns to Draft so you can edit it and schedule again." confirmLabel="Cancel schedule" onConfirm={() => act("unschedule", "")} />
      <p className="mt-4 text-xs text-mute"><Link href="/admin/email/campaigns" className="underline">Back to campaigns</Link></p>
    </>
  );
}
