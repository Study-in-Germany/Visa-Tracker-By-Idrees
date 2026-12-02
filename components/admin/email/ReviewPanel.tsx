"use client";

import { useEffect, useState } from "react";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import { Notice, Skeleton } from "@/components/ui/States";
import { apiFetch, jsonInit } from "@/lib/api";
import type { AudienceSummary } from "@/lib/broadcast/audience-types";
import type { PreflightIssue } from "@/lib/broadcast/preflight";
import { fmtDateTime, zonedToUtc } from "./shared";

type Review = {
  issues: PreflightIssue[];
  blocking: boolean;
  summary: AudienceSummary;
  sender: { fromName: string; fromEmail: string; replyTo: string | null; verified: boolean } | null;
  dns: { domain: string; spf: { found: boolean }; dmarc: { found: boolean; policy?: string }; dkim: { selector: string | null; found: boolean | null } } | null;
  usage: { eligible: number; perHour: number; perDay: number; estimatedHours: number };
  resources: { title: string; href: string }[];
};

const LEVEL = {
  error: { icon: "xcircle" as const, cls: "text-red-700", label: "Must fix" },
  warning: { icon: "alert" as const, cls: "text-amber-700", label: "Review" },
  info: { icon: "info" as const, cls: "text-mute", label: "Note" },
};

export default function ReviewPanel({ campaignId, subject, previewText, timezone, flush, onSent, onBackToStep }: {
  campaignId: string; subject: string; previewText: string; timezone: string; flush: () => Promise<void>; onSent: () => void; onBackToStep: (s: "audience" | "compose") => void;
}) {
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"now" | "later">("now");
  const [when, setWhen] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testTo, setTestTo] = useState("");
  const [testMsg, setTestMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function load() {
    setLoading(true);
    setError("");
    try {
      await flush();
      setReview(await apiFetch<Review>(`/api/admin/email/campaigns/${campaignId}/action`, jsonInit("POST", { action: "review", checkLinks: true })));
    } catch (e: any) {
      setError(e?.message || "The review could not be completed.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [campaignId]);

  const scheduledUtc = mode === "later" && when ? zonedToUtc(when, timezone) : null;
  const scheduleOk = mode === "now" || (scheduledUtc && scheduledUtc.getTime() > Date.now() + 60_000);

  async function send() {
    setBusy(true);
    setError("");
    try {
      await flush();
      await apiFetch(`/api/admin/email/campaigns/${campaignId}/action`, jsonInit("POST", mode === "now" ? { action: "send", confirm: true } : { action: "schedule", confirm: true, scheduledAt: scheduledUtc!.toISOString() }));
      onSent();
    } catch (e: any) {
      setError(e?.message || "Could not start the campaign.");
      setBusy(false);
    }
  }

  async function sendTest() {
    setTestMsg(null);
    try {
      await flush();
      await apiFetch(`/api/admin/email/campaigns/${campaignId}/action`, jsonInit("POST", { action: "test", testTo: testTo.trim() || undefined }));
      setTestMsg({ tone: "success", text: "Test email sent. It does not count toward the campaign." });
    } catch (e: any) {
      setTestMsg({ tone: "error", text: e?.message || "Could not send the test." });
    }
  }

  if (loading) return <div className="space-y-3"><Skeleton className="h-24 w-full" /><Skeleton className="h-48 w-full" /></div>;
  if (error && !review) return <Notice tone="error">{error}</Notice>;
  if (!review) return null;
  const s = review.summary;
  const rows: [string, string][] = [
    ["Subject", subject || "(none)"],
    ["Preview text", previewText || "(none)"],
    ["Sender", review.sender ? `${review.sender.fromName} <${review.sender.fromEmail}>${review.sender.verified ? "" : " (unverified)"}` : "(none)"],
    ["Reply-to", review.sender?.replyTo || "Same as sender"],
    ["Recipients", `${s.eligible.toLocaleString("en-US")} (${Object.entries(s.bySource).map(([k, v]) => `${v.toLocaleString("en-US")} ${k}`).join(", ") || "none"})`],
    ["Excluded", `${(s.suppressed + s.unsubscribed).toLocaleString("en-US")} suppressed or unsubscribed · ${s.consentPending.toLocaleString("en-US")} without consent · ${s.invalid.toLocaleString("en-US")} invalid`],
    ["Duplicates removed", s.duplicatesRemoved.toLocaleString("en-US")],
    ["Sending pace", `About ${review.usage.estimatedHours.toLocaleString("en-US")} h at ${review.usage.perHour}/h and ${review.usage.perDay}/day (limits you set; no per-email fee on SMTP)`],
  ];
  const groups = (["error", "warning", "info"] as const).map((l) => [l, review.issues.filter((i) => i.level === l)] as const).filter(([, a]) => a.length);

  return (
    <div className="mx-auto grid max-w-5xl gap-4 lg:grid-cols-[1fr_300px]">
      <div className="space-y-4">
        <section className="rounded-xl border border-line bg-paper-raised">
          <h2 className="border-b border-line px-4 py-2.5 text-[13px] font-semibold">Summary</h2>
          <dl className="divide-y divide-line text-[13px]">
            {rows.map(([k, v]) => <div key={k} className="grid grid-cols-[130px_1fr] gap-3 px-4 py-2"><dt className="text-mute">{k}</dt><dd className="min-w-0 break-words">{v}</dd></div>)}
            {review.resources.length > 0 && <div className="grid grid-cols-[130px_1fr] gap-3 px-4 py-2"><dt className="text-mute">Resource pages</dt><dd className="min-w-0 break-words">{review.resources.map((r) => r.href).join(", ")}</dd></div>}
          </dl>
        </section>

        <section className="rounded-xl border border-line bg-paper-raised">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <h2 className="text-[13px] font-semibold">Deliverability checks</h2>
            <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1 text-xs text-mute hover:text-ink-900"><Icon name="refresh" size={12} /> Re-run</button>
          </div>
          <div className="space-y-3 p-4">
            {review.dns && (
              <p className="flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
                <span className="font-medium">{review.dns.domain}</span>
                {([["SPF", review.dns.spf.found], ["DMARC", review.dns.dmarc.found], ["DKIM", review.dns.dkim.found]] as const).map(([l, v]) => (
                  <span key={l} className={v === true ? "text-green-700" : v === false ? "text-amber-700" : "text-mute"}>{l}: {v === true ? "found" : v === false ? "missing" : "not checked"}</span>
                ))}
              </p>
            )}
            {groups.length === 0 && <p className="text-sm text-green-700">No issues found.</p>}
            {groups.map(([level, list]) => (
              <ul key={level} className="space-y-1.5">
                {list.map((i, n) => (
                  <li key={n} className="flex items-start gap-2 text-[13px]">
                    <Icon name={LEVEL[level].icon} size={15} className={`mt-0.5 shrink-0 ${LEVEL[level].cls}`} />
                    <span><span className={`mr-1.5 text-[10px] font-bold uppercase ${LEVEL[level].cls}`}>{LEVEL[level].label}</span>{i.message}
                      {(i.code === "no_recipients" || i.code === "too_many") && <button type="button" onClick={() => onBackToStep("audience")} className="ml-1 underline">Change audience</button>}
                      {["empty_content", "image_missing", "link_missing", "link_placeholder", "image_alt"].includes(i.code) && <button type="button" onClick={() => onBackToStep("compose")} className="ml-1 underline">Edit email</button>}
                    </span>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </section>
      </div>

      <aside className="h-fit space-y-3 rounded-xl border border-line bg-paper-raised p-4 lg:sticky lg:top-3">
        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-mute">Send test</p>
          <div className="flex gap-1.5"><input value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="Your address (default)" aria-label="Test recipient" className="min-w-0 flex-1 rounded-lg border border-line-strong bg-paper-raised px-2.5 py-1.5 text-[13px]" /><Button size="sm" variant="secondary" onClick={sendTest}>Send</Button></div>
          {testMsg && <p className={`mt-1.5 text-xs ${testMsg.tone === "success" ? "text-green-700" : "text-red-700"}`}>{testMsg.text}</p>}
        </div>
        <hr className="border-line" />
        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-mute">When</p>
          <div role="radiogroup" className="flex gap-1.5">
            {([["now", "Send now"], ["later", "Schedule"]] as const).map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={mode === v} onClick={() => setMode(v)} className={`flex-1 rounded-lg border px-2 py-1.5 text-[13px] font-medium ${mode === v ? "border-ink-800 bg-ink-800 text-paper-raised" : "border-line-strong"}`}>{l}</button>)}
          </div>
          {mode === "later" && (
            <div className="mt-2">
              <input type="datetime-local" aria-label="Send time" value={when} onChange={(e) => setWhen(e.target.value)} className="w-full rounded-lg border border-line-strong bg-paper-raised px-2.5 py-1.5 text-[13px]" />
              <p className="mt-1 text-[11px] text-mute">Time zone: {timezone}{scheduledUtc ? ` · ${fmtDateTime(scheduledUtc, timezone)}` : ""}</p>
            </div>
          )}
        </div>
        <label className="flex items-start gap-2 text-[12px]"><input type="checkbox" className="mt-0.5" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} /><span>I have reviewed the audience and content, and I confirm these recipients may receive this email.</span></label>
        {error && <Notice tone="error">{error}</Notice>}
        <Button fullWidth disabled={review.blocking || !confirmed || !scheduleOk} loading={busy} onClick={send}>{mode === "now" ? `Send to ${s.eligible.toLocaleString("en-US")}` : "Schedule campaign"}</Button>
        {review.blocking && <p className="text-[11px] text-red-700">Fix the items marked “Must fix” to continue.</p>}
        <p className="text-[11px] leading-snug text-mute">Checks reduce common problems. They can not guarantee inbox placement; Gmail may still file promotional mail under Promotions.</p>
      </aside>
    </div>
  );
}
