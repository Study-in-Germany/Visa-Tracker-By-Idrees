"use client";

import Link from "next/link";
import PageHeader from "@/components/ui/PageHeader";
import Icon from "@/components/ui/Icon";
import { ErrorState, Notice } from "@/components/ui/States";
import { Kpi, Section } from "@/components/admin/parts";
import CampaignTable from "@/components/admin/email/CampaignTable";
import { useApi } from "@/hooks/useApi";

type Overview = {
  totalSubscribers: number; eligibleRecipients: number; emailsSent: number; delivered: number | null; failed: number; bounceRate: number; unsubscribed: number; scheduled: number;
  throughput: { last24h: number; lastHour: number; perHour: number; perDay: number };
  health: { smtpConfigured: boolean; verifiedSenders: number };
};

export default function EmailOverviewPage() {
  const { data, error, reload } = useApi<Overview>("/api/admin/email/overview");
  return (
    <>
      <PageHeader title="Email Broadcasts" actions={<Link href="/admin/email/compose" className="btn-primary"><Icon name="plus" size={14} /> Create Broadcast</Link>} />
      {error && !data ? <div className="card"><ErrorState error={error} onRetry={reload} /></div> : (
        <>
          {data && (!data.health.smtpConfigured || data.health.verifiedSenders === 0) && (
            <div className="mb-3"><Notice tone="info">{!data.health.smtpConfigured ? "SMTP credentials are not configured for broadcasts. " : "No verified sender yet. "}<Link href="/admin/email/settings" className="font-semibold underline">Open Email Settings</Link> to finish setup before sending.</Notice></div>
          )}
          <section aria-label="Broadcast summary" className="mb-4 grid grid-cols-2 gap-2.5 md:grid-cols-4">
            <Kpi icon="users" label="Total subscribers" value={data?.totalSubscribers} tone="blue" />
            <Kpi icon="checkCircle" label="Eligible recipients" value={data?.eligibleRecipients} tone="green" />
            <Kpi icon="send" label="Emails sent" value={data?.emailsSent} sub="Accepted by the mail server" />
            <Kpi icon="inbox" label="Confirmed delivered" value={data?.delivered ?? undefined} sub={data ? "Not available over SMTP" : undefined} />
            <Kpi icon="xcircle" label="Failed deliveries" value={data?.failed} tone="red" />
            <Kpi icon="alert" label="Bounce rate" value={data ? Math.round(data.bounceRate * 1000) / 10 : undefined} sub="percent of attempts" tone="amber" />
            <Kpi icon="logout" label="Unsubscribed" value={data?.unsubscribed} />
            <Kpi icon="calendarClock" label="Scheduled campaigns" value={data?.scheduled} tone="blue" href="/admin/email/campaigns?status=SCHEDULED" />
          </section>
          {data && <p className="mb-3 text-xs text-mute">Sent in the last hour: <strong className="tabular-nums">{data.throughput.lastHour}</strong> of {data.throughput.perHour} · last 24 h: <strong className="tabular-nums">{data.throughput.last24h}</strong> of {data.throughput.perDay}</p>}
        </>
      )}
      <Section title="Campaigns" flush action={<Link href="/admin/email/campaigns" className="text-xs font-semibold underline">View all</Link>}>
        <div className="p-3"><CampaignTable pageSize={8} /></div>
      </Section>
    </>
  );
}
