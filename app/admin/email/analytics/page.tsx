"use client";

import Link from "next/link";
import PageHeader from "@/components/ui/PageHeader";
import { ErrorState, Notice, Skeleton } from "@/components/ui/States";
import { Section } from "@/components/admin/parts";
import { fmtDateTime, StatusPill } from "@/components/admin/email/shared";
import { useApi } from "@/hooks/useApi";

type A = {
  counts: Record<string, number>;
  recent: { id: string; type: string; detail: string | null; createdAt: string; campaignId: string; recipient: { email: string } | null }[];
  campaigns: { id: string; name: string; status: string; recipientCount: number; trackClicks: boolean; accepted: number; failed: number; bounced: number; skipped: number; uncertain: number; pending: number; clicks: number; unsubscribes: number }[];
  notes: { delivered: string };
};

const maskEmail = (e: string) => { const [n, d] = e.split("@"); return `${n.slice(0, 2)}***@${d}`; };

export default function AnalyticsPage() {
  const { data, error, reload } = useApi<A>("/api/admin/email/analytics");
  if (error && !data) return <div className="card"><ErrorState error={error} onRetry={reload} /></div>;
  if (!data) return <Skeleton className="h-64 w-full" />;
  const c = data.counts;
  const events: [string, string][] = [["SMTP_ACCEPTED", "Accepted by mail server"], ["DEFERRED", "Deferred (retrying)"], ["BOUNCED", "Bounced"], ["FAILED", "Failed"], ["UNCERTAIN", "Uncertain"], ["SKIPPED", "Skipped before sending"], ["UNSUBSCRIBED", "Unsubscribed"], ["CLICKED", "Link clicks (if enabled)"]];
  return (
    <>
      <PageHeader title="Email analytics" />
      <Notice tone="info">{data.notes.delivered} Click counts include security scanners and link previews, so they are indicative only. Open tracking is not used.</Notice>
      <section aria-label="Event totals" className="my-4 grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {events.map(([k, l]) => (
          <div key={k} className="card p-3"><p className="text-[22px] font-bold leading-none tabular-nums">{(c[k] ?? 0).toLocaleString("en-US")}</p><p className="mt-1 text-[11px] font-medium uppercase tracking-wider text-mute">{l}</p></div>
        ))}
      </section>
      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Section title="Campaigns" flush>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[12px]">
              <thead className="bg-paper-sunk text-mute"><tr>{["Campaign", "Status", "Recipients", "Accepted", "Failed", "Skipped", "Uncertain", "Unsubs", "Clicks"].map((h) => <th key={h} className="px-2.5 py-1.5 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {data.campaigns.map((r) => (
                  <tr key={r.id} className="h-10 border-t border-line">
                    <td className="max-w-[180px] truncate px-2.5 font-medium"><Link href={`/admin/email/campaigns/${r.id}`} className="hover:underline">{r.name}</Link></td>
                    <td className="px-2.5"><StatusPill status={r.status} /></td>
                    <td className="px-2.5 tabular-nums">{r.recipientCount}</td><td className="px-2.5 tabular-nums">{r.accepted}</td><td className="px-2.5 tabular-nums">{r.failed + r.bounced}</td><td className="px-2.5 tabular-nums">{r.skipped}</td><td className="px-2.5 tabular-nums">{r.uncertain}</td><td className="px-2.5 tabular-nums">{r.unsubscribes}</td><td className="px-2.5 tabular-nums">{r.trackClicks ? r.clicks : "off"}</td>
                  </tr>
                ))}
                {!data.campaigns.length && <tr><td colSpan={9} className="px-3 py-8 text-center text-mute">No sent campaigns yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </Section>
        <Section title="Recent problems and opt-outs">
          <ul className="space-y-2 text-[12px]">
            {data.recent.map((e) => <li key={e.id}><span className="font-semibold">{e.type.replace(/_/g, " ").toLowerCase()}</span> <span className="text-mute">{fmtDateTime(e.createdAt)}</span>{e.recipient && <span className="block text-mute">{maskEmail(e.recipient.email)}</span>}{e.detail && <span className="block truncate text-mute" title={e.detail}>{e.detail}</span>}</li>)}
            {!data.recent.length && <li className="text-mute">Nothing to report.</li>}
          </ul>
        </Section>
      </div>
    </>
  );
}
