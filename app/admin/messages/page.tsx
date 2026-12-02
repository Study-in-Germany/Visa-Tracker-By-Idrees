"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import PageHeader from "@/components/ui/PageHeader";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import Icon from "@/components/ui/Icon";
import Pagination from "@/components/ui/Pagination";
import { Chip } from "@/components/ui/Chip";
import { EmptyState, ErrorState, LoadingBlock, Notice } from "@/components/ui/States";
import { timeAgo } from "@/components/admin/parts";
import { invalidateApi, useApi } from "@/hooks/useApi";
import { apiFetch, jsonInit } from "@/lib/api";
import { CONTACT_CATEGORIES, CONTACT_CATEGORY_LABELS } from "@/lib/contact/constants";

type Status = "NEW" | "READ" | "RESOLVED" | "ARCHIVED";
type Notify = "PENDING" | "SENT" | "FAILED" | "SKIPPED";

type Row = { id: string; name: string; email: string; category: string; subject: string; preview: string; status: Status; notifyStatus: Notify; createdAt: string };
type List = { items: Row[]; total: number; page: number; pageCount: number; counts: Partial<Record<Status, number>> };
type Detail = {
  id: string; name: string; email: string; category: string; subject: string; message: string; status: Status;
  notifyStatus: Notify; notifyAttempts: number; notifyError: string | null; notifiedAt: string | null;
  readAt: string | null; resolvedAt: string | null; archivedAt: string | null; createdAt: string;
};

const TABS: { value: Status | ""; label: string }[] = [
  { value: "NEW", label: "New" },
  { value: "READ", label: "Read" },
  { value: "RESOLVED", label: "Resolved" },
  { value: "ARCHIVED", label: "Archived" },
  { value: "", label: "All" },
];

const STATUS_LABEL: Record<Status, string> = { NEW: "New", READ: "Read", RESOLVED: "Resolved", ARCHIVED: "Archived" };
const STATUS_TONE = { NEW: "accent", READ: "neutral", RESOLVED: "good", ARCHIVED: "neutral" } as const;
const NOTIFY_LABEL: Record<Notify, string> = { PENDING: "Email pending", SENT: "Email sent", FAILED: "Email failed", SKIPPED: "Email not sent" };
const NOTIFY_TONE = { PENDING: "warn", SENT: "good", FAILED: "bad", SKIPPED: "warn" } as const;

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");
const fullDate = (iso: string) => new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });

function MessageModal({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { data, error, loading, reload } = useApi<{ message: Detail }>(`/api/admin/messages/${id}`);
  const m = data?.message;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function setStatus(status: Status) {
    setBusy(true);
    setNote(null);
    try {
      await apiFetch(`/api/admin/messages/${id}`, jsonInit("PATCH", { status }));
      invalidateApi("/api/admin/messages");
      reload();
      onChanged();
    } catch (e) {
      setNote({ tone: "error", text: errText(e) });
    } finally {
      setBusy(false);
    }
  }

  // Opening a new message marks it as read.
  useEffect(() => {
    if (m?.status === "NEW") void setStatus("READ");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m?.id, m?.status === "NEW"]);

  async function retry() {
    setBusy(true);
    setNote(null);
    try {
      const r = await apiFetch<{ notifyStatus: Notify }>(`/api/admin/messages/${id}/notify`, jsonInit("POST", {}));
      setNote(r.notifyStatus === "SENT" ? { tone: "success", text: "Notification email sent." } : { tone: "error", text: "The notification could not be sent. See the reason below." });
      invalidateApi("/api/admin/messages");
      reload();
      onChanged();
    } catch (e) {
      setNote({ tone: "error", text: errText(e) });
    } finally {
      setBusy(false);
    }
  }

  const replyHref = m ? `mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.subject}`)}` : "#";

  return (
    <Modal
      open
      onClose={onClose}
      variant="drawer"
      size="lg"
      title={m ? m.subject : "Message"}
      footer={
        m ? (
          <>
            <a href={replyHref} className="btn-primary"><Icon name="mail" size={15} /> Reply by email</a>
            {m.status === "RESOLVED" ? (
              <button className="btn-secondary" disabled={busy} onClick={() => setStatus("READ")}>Reopen</button>
            ) : (
              <button className="btn-secondary" disabled={busy || m.status === "ARCHIVED"} onClick={() => setStatus("RESOLVED")}>Mark resolved</button>
            )}
            {m.status === "ARCHIVED" ? (
              <button className="btn-secondary" disabled={busy} onClick={() => setStatus("READ")}>Unarchive</button>
            ) : (
              <button className="btn-secondary" disabled={busy} onClick={() => setStatus("ARCHIVED")}>Archive</button>
            )}
            <button className="btn-secondary" disabled={busy || m.status === "NEW"} onClick={() => setStatus("NEW")}>Mark unread</button>
          </>
        ) : undefined
      }
    >
      {loading && !m ? <LoadingBlock rows={3} /> : error ? <ErrorState error={error} onRetry={reload} /> : m ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Chip tone={STATUS_TONE[m.status]}>{STATUS_LABEL[m.status]}</Chip>
            <Chip>{CONTACT_CATEGORY_LABELS[m.category] ?? m.category}</Chip>
            <Chip tone={NOTIFY_TONE[m.notifyStatus]}>{NOTIFY_LABEL[m.notifyStatus]}</Chip>
          </div>

          <dl className="grid grid-cols-[6.5rem_1fr] gap-x-4 gap-y-2 text-[14px]">
            <dt className="text-mute">From</dt><dd className="font-semibold">{m.name}</dd>
            <dt className="text-mute">Email</dt><dd><a className="underline underline-offset-2 break-all" href={`mailto:${m.email}`}>{m.email}</a></dd>
            <dt className="text-mute">Received</dt><dd>{fullDate(m.createdAt)} <span className="text-mute">· {timeAgo(m.createdAt)}</span></dd>
            {m.resolvedAt && <><dt className="text-mute">Resolved</dt><dd>{fullDate(m.resolvedAt)}</dd></>}
          </dl>

          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-mute">Message</p>
            {/* Plain text only: rendered as text, never as HTML. */}
            <div className="select-text whitespace-pre-wrap break-words rounded-lg border border-line bg-paper p-3.5 text-[14px] leading-relaxed">{m.message}</div>
          </div>

          {(m.notifyStatus === "FAILED" || m.notifyStatus === "SKIPPED" || m.notifyStatus === "PENDING") && (
            <div className="space-y-2">
              <Notice tone="error">
                The notification email to the team {m.notifyStatus === "FAILED" ? "failed" : "was not sent"}
                {m.notifyError ? `: ${m.notifyError}` : "."} The message itself is safe here.
              </Notice>
              <button className="btn-secondary" disabled={busy} onClick={retry}>{busy ? "Retrying…" : "Retry notification"}</button>
            </div>
          )}
          {m.notifyStatus === "SENT" && m.notifiedAt && <p className="text-[12px] text-mute">Team notified by email on {fullDate(m.notifiedAt)}.</p>}
          {note && <Notice tone={note.tone}>{note.text}</Notice>}
        </div>
      ) : null}
    </Modal>
  );
}

function Inbox() {
  const router = useRouter();
  const params = useSearchParams();
  const openId = params.get("open");
  const [status, setStatus] = useState<Status | "">("NEW");
  const [category, setCategory] = useState("");
  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => { setQ(qInput.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [qInput]);

  const sp = new URLSearchParams({ page: String(page), pageSize: "20" });
  if (status) sp.set("status", status);
  if (category) sp.set("category", category);
  if (q) sp.set("q", q);
  const { data, error, loading, reload } = useApi<List>(`/api/admin/messages?${sp}`);
  const unread = data?.counts?.NEW ?? 0;

  const open = (id: string) => router.replace(`/admin/messages?open=${encodeURIComponent(id)}`, { scroll: false });
  const close = () => { router.replace("/admin/messages", { scroll: false }); reload(); };

  return (
    <>
      <PageHeader title="Messages & Feedback" description={`Messages sent through the contact form on the landing page. ${unread} unread. WhatsApp conversations happen in WhatsApp and are not listed here.`} />

      <div role="tablist" aria-label="Message status" className="-mx-3 mb-3 flex gap-1.5 overflow-x-auto px-3 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
        {TABS.map((t) => {
          const n = t.value ? data?.counts?.[t.value] ?? 0 : Object.values(data?.counts ?? {}).reduce((a, b) => a + (b ?? 0), 0);
          const active = status === t.value;
          return (
            <button key={t.label} role="tab" type="button" aria-selected={active} onClick={() => { setStatus(t.value); setPage(1); }}
              className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold transition-colors ${active ? "border-ink-800 bg-ink-800 text-paper-raised" : "border-line-strong bg-paper-raised text-ink-800 hover:bg-paper-sunk"}`}>
              {t.label}
              <span className={`tabular-nums ${t.value === "NEW" && n > 0 && !active ? "grid h-5 min-w-[20px] place-items-center rounded-full bg-clay-500 px-1 text-[11px] text-white" : "opacity-70"}`}>{n}</span>
            </button>
          );
        })}
      </div>

      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_16rem]">
        <label className="relative block">
          <span className="sr-only">Search messages</span>
          <Icon name="search" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute" />
          <input className="input !pl-9" type="search" placeholder="Search name, email, subject or text" value={qInput} onChange={(e) => setQInput(e.target.value)} maxLength={80} />
        </label>
        <Select label="Category" value={category} onChange={(v) => { setCategory(v); setPage(1); }} options={[{ value: "", label: "All categories" }, ...CONTACT_CATEGORIES.map((c) => ({ value: c.value, label: c.label }))]} />
      </div>

      {error && !data ? (
        <div className="card"><ErrorState error={error} onRetry={reload} /></div>
      ) : loading && !data ? (
        <LoadingBlock rows={4} />
      ) : !data?.items.length ? (
        <div className="card"><EmptyState title={q || category ? "Nothing matches" : status === "NEW" ? "No new messages" : "No messages here"} hint={q || category ? "Try a different search or category." : "Messages sent from the landing page show up here."} /></div>
      ) : (
        <ul className={`card divide-y divide-line overflow-hidden p-0 transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
          {data.items.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => open(r.id)} className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-paper-sunk focus-visible:bg-paper-sunk">
                <span aria-hidden="true" className={`mt-[7px] h-2 w-2 shrink-0 rounded-full ${r.status === "NEW" ? "bg-clay-500" : "bg-transparent"}`} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className={`text-[14px] ${r.status === "NEW" ? "font-semibold" : "font-medium"}`}>{r.name}</span>
                    <span className="truncate text-[12px] text-mute">{r.email}</span>
                  </span>
                  <span className={`block truncate text-[13.5px] ${r.status === "NEW" ? "font-semibold" : ""}`}>{r.subject}</span>
                  <span className="block truncate text-[13px] text-mute">{r.preview}</span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <Chip>{CONTACT_CATEGORY_LABELS[r.category] ?? r.category}</Chip>
                    {r.status !== "NEW" && <Chip tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Chip>}
                    {r.notifyStatus !== "SENT" && <Chip tone={NOTIFY_TONE[r.notifyStatus]}>{NOTIFY_LABEL[r.notifyStatus]}</Chip>}
                  </span>
                </span>
                <time dateTime={r.createdAt} className="shrink-0 text-[12px] text-mute">{timeAgo(r.createdAt)}</time>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Pagination className="mt-4" page={data?.page ?? 1} pageCount={data?.pageCount ?? 1} total={data?.total} noun="messages" onPage={setPage} />

      {openId && <MessageModal id={openId} onClose={close} onChanged={reload} />}
    </>
  );
}

export default function AdminMessagesPage() {
  return (
    <Suspense fallback={<LoadingBlock rows={4} />}>
      <Inbox />
    </Suspense>
  );
}
