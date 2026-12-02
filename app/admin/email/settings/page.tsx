"use client";

import { useEffect, useState } from "react";
import PageHeader from "@/components/ui/PageHeader";
import Button from "@/components/ui/Button";
import { ErrorState, Notice, Skeleton } from "@/components/ui/States";
import { Section } from "@/components/admin/parts";
import { fmtDateTime } from "@/components/admin/email/shared";
import { invalidateApi, useApi } from "@/hooks/useApi";
import { apiFetch, jsonInit } from "@/lib/api";

type Limits = { maxRecipientsPerCampaign: number; emailsPerHour: number; emailsPerDay: number; batchSize: number; concurrency: number; maxConcurrentCampaigns: number; maxImportRows: number; maxImageMb: number; maxResourceMb: number; maxStorageMb: number; trackClicks: boolean; timezone: string };
type Settings = { limits: Limits; defaults: Limits; status: { transport: string; smtpConfigured: boolean; objectStorage: string; privateBucket: boolean; cronSecretSet: boolean; dkimSelector: string | null; siteUrl: string | null } };
type Sender = { id: string; label: string; fromName: string; fromEmail: string; replyTo: string | null; verifiedAt: string | null; isDefault: boolean; active: boolean };
type Dns = { domain: string; spf: { found: boolean; record?: string }; dmarc: { found: boolean; record?: string; policy?: string }; dkim: { selector: string | null; found: boolean | null } };

const inputCls = "w-full rounded-lg border border-line-strong bg-paper-raised px-2.5 py-1.5 text-[13px]";
const LIMIT_FIELDS: [keyof Limits, string, string][] = [
  ["emailsPerHour", "Emails per hour", "Provider hourly cap. Keep below your SMTP provider's limit."], ["emailsPerDay", "Emails per day", "Gmail accounts allow roughly 500/day; Workspace about 2,000."],
  ["maxRecipientsPerCampaign", "Recipients per campaign", ""], ["maxConcurrentCampaigns", "Concurrent campaigns", ""], ["batchSize", "Batch size", "Messages claimed per worker cycle."], ["concurrency", "Concurrency", "Parallel sends within a batch."],
  ["maxImportRows", "Imported recipients", ""], ["maxImageMb", "Max image size (MB)", ""], ["maxResourceMb", "Max resource size (MB)", ""], ["maxStorageMb", "Total asset storage (MB)", ""],
];

function Status({ ok, label, hint }: { ok: boolean; label: string; hint?: string }) {
  return <li className="flex items-start gap-2 text-[13px]"><span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${ok ? "bg-green-600" : "bg-amber-500"}`} aria-hidden="true" /><span><span className="font-medium">{label}</span>{hint && <span className="block text-xs text-mute">{hint}</span>}</span><span className="sr-only">{ok ? "OK" : "Needs attention"}</span></li>;
}

export default function EmailSettingsPage() {
  const { data, error, reload } = useApi<Settings>("/api/admin/email/settings");
  const senders = useApi<{ items: Sender[]; smtpDomain: string | null; allowedDomains: string[] }>("/api/admin/email/senders");
  const [limits, setLimits] = useState<Limits | null>(null);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [form, setForm] = useState({ label: "", fromName: "", fromEmail: "", replyTo: "" });
  const [dns, setDns] = useState<Record<string, { dns: Dns; smtp: { ok: boolean; error?: string } }>>({});

  useEffect(() => { if (data && !limits) setLimits(data.limits); }, [data, limits]);

  async function saveLimits() {
    try { await apiFetch("/api/admin/email/settings", jsonInit("PUT", { limits })); invalidateApi("/api/admin/email"); setMsg({ tone: "success", text: "Settings saved." }); reload(); } catch (e: any) { setMsg({ tone: "error", text: e?.message || "Could not save." }); }
  }
  async function addSender() {
    try { await apiFetch("/api/admin/email/senders", jsonInit("POST", { ...form, replyTo: form.replyTo || null })); invalidateApi("/api/admin/email/senders"); setForm({ label: "", fromName: "", fromEmail: "", replyTo: "" }); senders.reload(); setMsg({ tone: "success", text: "Sender added. Check its DNS, then verify it." }); } catch (e: any) { setMsg({ tone: "error", text: e?.message || "Could not add the sender." }); }
  }
  async function senderAction(id: string, action: string) {
    try {
      const r = await apiFetch<any>(`/api/admin/email/senders/${id}`, jsonInit("POST", { action }));
      if (action === "check") setDns((d) => ({ ...d, [id]: r }));
      else { invalidateApi("/api/admin/email/senders"); senders.reload(); setMsg({ tone: "success", text: action === "verify" ? "Sender verified." : "Updated." }); }
    } catch (e: any) { setMsg({ tone: "error", text: e?.message || "That did not work." }); }
  }
  async function testSmtp() {
    try { const r = await apiFetch<{ smtp: { ok: boolean; error?: string } }>("/api/admin/email/settings", { method: "POST" }); setMsg({ tone: r.smtp.ok ? "success" : "error", text: r.smtp.ok ? "SMTP login succeeded." : `SMTP login failed: ${r.smtp.error}` }); } catch (e: any) { setMsg({ tone: "error", text: e?.message || "Test failed." }); }
  }

  if (error && !data) return <div className="card"><ErrorState error={error} onRetry={reload} /></div>;
  if (!data || !limits) return <Skeleton className="h-64 w-full" />;
  const st = data.status;
  return (
    <>
      <PageHeader title="Email settings" description="Credentials live in environment variables and are never shown here. See EMAIL_BROADCAST_SETUP.md." />
      {msg && <div className="mb-3" role="status"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Status" action={<Button size="sm" variant="outline" onClick={testSmtp}>Test SMTP login</Button>}>
          <ul className="space-y-2.5">
            <Status ok={st.smtpConfigured} label={`SMTP transport (${st.transport})`} hint={st.smtpConfigured ? "Credentials are set." : "Set BROADCAST_SMTP_* or SMTP_*/GMAIL_* variables."} />
            <Status ok={st.objectStorage === "s3"} label={`Object storage: ${st.objectStorage === "s3" ? "S3 compatible" : st.objectStorage === "local-dev" ? "local disk (development only)" : "not configured"}`} hint="Required in production for images and resources." />
            <Status ok={st.privateBucket} label="Private bucket for restricted files" hint={st.privateBucket ? undefined : "Set S3_PRIVATE_BUCKET to allow restricted resources."} />
            <Status ok={st.cronSecretSet} label="CRON_SECRET set" hint="Needed for the scheduled worker endpoint /api/cron/broadcast." />
            <Status ok={!!st.dkimSelector} label="DKIM selector configured" hint={st.dkimSelector ? `Selector “${st.dkimSelector}”` : "Optional: set BROADCAST_DKIM_SELECTOR so DKIM can be checked."} />
            <Status ok={!!st.siteUrl && st.siteUrl.startsWith("https://")} label="SITE_URL uses HTTPS" hint="Unsubscribe and resource links are built from this." />
          </ul>
        </Section>

        <Section title="Limits and tracking" action={<Button size="sm" onClick={saveLimits}>Save</Button>}>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {LIMIT_FIELDS.map(([k, l, h]) => (
              <label key={k} className="block text-[12px] font-medium">{l}
                <input type="number" min={1} value={limits[k] as number} onChange={(e) => setLimits({ ...limits, [k]: Number(e.target.value) })} className={`${inputCls} mt-0.5`} />
                {h && <span className="mt-0.5 block text-[11px] font-normal text-mute">{h}</span>}
              </label>
            ))}
            <label className="block text-[12px] font-medium">Time zone<input value={limits.timezone} onChange={(e) => setLimits({ ...limits, timezone: e.target.value })} className={`${inputCls} mt-0.5`} placeholder="Asia/Karachi" /><span className="mt-0.5 block text-[11px] font-normal text-mute">IANA name. Used when scheduling. Times are stored in UTC.</span></label>
            <label className="flex items-start gap-2 text-[12px] sm:col-span-2"><input type="checkbox" className="mt-0.5" checked={limits.trackClicks} onChange={(e) => setLimits({ ...limits, trackClicks: e.target.checked })} /><span><strong>Allow click tracking</strong> (off by default). Links are routed through a signed redirect on your domain. Counts include scanners and are not proof of engagement. Each campaign must also opt in.</span></label>
          </div>
        </Section>
      </div>

      <Section title="Sender identities" className="mt-4" hint={senders.data ? `Approved domains: ${senders.data.allowedDomains.join(", ") || "none"}` : undefined}>
        <div className="space-y-3">
          {senders.data?.items.map((s) => (
            <div key={s.id} className="rounded-lg border border-line p-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="text-[13px] font-semibold">{s.fromName} &lt;{s.fromEmail}&gt;</p>
                {s.isDefault && <span className="rounded bg-paper-sunk px-1.5 py-0.5 text-[11px] font-semibold">Default</span>}
                {s.verifiedAt ? <span className="text-xs text-green-700">Verified {fmtDateTime(s.verifiedAt)}</span> : <span className="text-xs text-amber-700">Not verified</span>}
                {!s.active && <span className="text-xs text-mute">Disabled</span>}
                <span className="ml-auto flex flex-wrap gap-1">
                  <Button size="sm" variant="outline" onClick={() => senderAction(s.id, "check")}>Check DNS</Button>
                  {!s.verifiedAt ? <Button size="sm" onClick={() => senderAction(s.id, "verify")}>Verify</Button> : <Button size="sm" variant="ghost" onClick={() => senderAction(s.id, "unverify")}>Unverify</Button>}
                  {!s.isDefault && s.active && <Button size="sm" variant="ghost" onClick={() => senderAction(s.id, "default")}>Make default</Button>}
                  <Button size="sm" variant="ghost" onClick={() => senderAction(s.id, s.active ? "disable" : "enable")}>{s.active ? "Disable" : "Enable"}</Button>
                </span>
              </div>
              {dns[s.id] && (
                <ul className="mt-2 grid gap-1 text-[12px] sm:grid-cols-3">
                  <li className={dns[s.id].dns.spf.found ? "text-green-700" : "text-amber-700"}>SPF: {dns[s.id].dns.spf.found ? "found" : "missing"}</li>
                  <li className={dns[s.id].dns.dmarc.found ? "text-green-700" : "text-amber-700"}>DMARC: {dns[s.id].dns.dmarc.found ? `found (p=${dns[s.id].dns.dmarc.policy ?? "?"})` : "missing"}</li>
                  <li className={dns[s.id].dns.dkim.found ? "text-green-700" : "text-mute"}>DKIM: {dns[s.id].dns.dkim.found === null ? "no selector set" : dns[s.id].dns.dkim.found ? "found" : "not found"}</li>
                  <li className={`sm:col-span-3 ${dns[s.id].smtp.ok ? "text-green-700" : "text-red-700"}`}>SMTP login: {dns[s.id].smtp.ok ? "ok" : dns[s.id].smtp.error}</li>
                </ul>
              )}
            </div>
          ))}
          {senders.data && !senders.data.items.length && <p className="text-sm text-mute">No sender yet. Add one below. Its domain must match your SMTP account or an approved domain.</p>}
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_1.3fr_1.3fr_auto]">
            <input value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="Label" aria-label="Label" className={inputCls} />
            <input value={form.fromName} onChange={(e) => setForm({ ...form, fromName: e.target.value })} placeholder="Display name" aria-label="Display name" className={inputCls} />
            <input value={form.fromEmail} onChange={(e) => setForm({ ...form, fromEmail: e.target.value })} type="email" placeholder="From address" aria-label="From address" className={inputCls} />
            <input value={form.replyTo} onChange={(e) => setForm({ ...form, replyTo: e.target.value })} type="email" placeholder="Reply-to (optional)" aria-label="Reply-to" className={inputCls} />
            <Button size="sm" disabled={!form.label || !form.fromName || !form.fromEmail} onClick={addSender}>Add</Button>
          </div>
        </div>
      </Section>
    </>
  );
}
