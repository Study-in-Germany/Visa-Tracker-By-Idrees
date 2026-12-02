"use client";

import { useMemo, useState } from "react";
import PageHeader from "@/components/ui/PageHeader";
import Field from "@/components/ui/Field";
import Modal from "@/components/ui/Modal";
import Toggle from "@/components/ui/Toggle";
import Select from "@/components/ui/Select";
import Icon from "@/components/ui/Icon";
import { EmptyState, ErrorState, LoadingBlock, Notice } from "@/components/ui/States";
import { timeAgo } from "@/components/admin/parts";
import { invalidateApi, useApi } from "@/hooks/useApi";
import { apiFetch, jsonInit } from "@/lib/api";

type Teacher = {
  id: string; slug: string; name: string; imageUrl: string | null; imageAlt: string | null; headline: string | null; tagline: string | null;
  intro: string | null; philosophy: string | null; academicBackground: string | null; experience: string | null; approach: string | null;
  qualifications: string[]; specializations: string[]; levels: string[]; active: boolean; sortOrder: number;
  reviewCounts: Record<string, number>;
};
type Review = {
  id: string; teacherId: string; status: string; source: "IMPORTED" | "PLATFORM"; verified: boolean; displayName: string | null; anonymous: boolean;
  title: string | null; content: string; topics: string[]; courseLevel: string | null; batch: string | null; editorialTitle: string | null;
  featuredQuote: string | null; editorialTopic: string | null; isFeatured: boolean; moderationNote: string | null; createdAt: string;
  teacher: { name: string; slug: string };
};

const TABS = ["Reviews", "Teachers"] as const;
const STATUS_FILTERS = ["PUBLISHED", "PENDING", "REJECTED", "ARCHIVED"] as const;
const lines = (v: string) => v.split("\n").map((s) => s.trim()).filter(Boolean);

function errText(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong.";
}

/* ───────────── Reviews ───────────── */

function ReviewCard({ r, onDone }: { r: Review; onDone: (msg: string) => void }) {
  const [quote, setQuote] = useState(r.featuredQuote ?? "");
  const [title, setTitle] = useState(r.editorialTitle ?? "");
  const [topic, setTopic] = useState(r.editorialTopic ?? "");
  const [note, setNote] = useState(r.moderationNote ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function patch(body: Record<string, unknown>, message: string) {
    setBusy(true);
    setError("");
    try {
      await apiFetch(`/api/admin/german/reviews/${r.id}`, jsonInit("PATCH", body));
      invalidateApi("/api/admin/german");
      onDone(message);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  }

  // Selecting text in the read-only original copies it verbatim into the quote field.
  function useSelection() {
    const sel = window.getSelection()?.toString().replace(/\s+/g, " ").trim() ?? "";
    if (!sel) return setError("Select text inside the original review first.");
    if (!r.content.replace(/\s+/g, " ").includes(sel)) return setError("That selection is not part of the original review.");
    setError("");
    setQuote(sel);
  }

  const editorial = { featuredQuote: quote || null, editorialTitle: title || null, editorialTopic: topic || null, moderationNote: note || null };

  return (
    <article className="card p-4">
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
        <span className="rounded-md bg-paper-sunk px-1.5 py-0.5">{r.status}</span>
        <span className="rounded-md bg-paper-sunk px-1.5 py-0.5">{r.source === "PLATFORM" ? "Submitted on site" : "Imported"}</span>
        {r.verified && <span className="inline-flex items-center gap-1 rounded-md bg-green-50 px-1.5 py-0.5 text-green-700"><Icon name="badgeCheck" size={11} /> Verified</span>}
        {r.isFeatured && <span className="rounded-md bg-blue-50 px-1.5 py-0.5 text-blue-700">Featured</span>}
        <span className="font-normal text-mute">{timeAgo(r.createdAt)}</span>
      </div>
      <h3 className="mt-2 text-[15px] font-semibold">
        {r.anonymous ? "Anonymous student" : r.displayName} <span className="font-normal text-mute">· {r.teacher.name}</span>
      </h3>
      <p className="text-xs text-mute">{[r.courseLevel, r.batch && `Batch ${r.batch}`, r.topics.join(", ")].filter(Boolean).join(" · ")}</p>
      {r.title && <p className="mt-1 text-[13px] font-medium">Student title: {r.title}</p>}
      {r.moderationNote?.startsWith("Auto-flag") && <div className="mt-2"><Notice tone="error">{r.moderationNote}</Notice></div>}

      <p className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-mute">Original (read-only)</p>
      <div className="mt-1 max-h-60 overflow-y-auto whitespace-pre-line rounded-lg border border-line bg-paper p-3 text-[13px] leading-relaxed select-text">{r.content}</div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="Editorial title" htmlFor={`t-${r.id}`}><input id={`t-${r.id}`} className="input" maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Editorial topic" htmlFor={`o-${r.id}`}><input id={`o-${r.id}`} className="input" maxLength={120} value={topic} onChange={(e) => setTopic(e.target.value)} /></Field>
        <Field label="Featured quote" htmlFor={`q-${r.id}`} hint="Must be copied exactly from the original." className="sm:col-span-2">
          <textarea id={`q-${r.id}`} className="input min-h-[64px]" maxLength={400} value={quote} onChange={(e) => setQuote(e.target.value)} />
          <button type="button" className="btn-secondary mt-1.5 !min-h-[34px] text-xs" onClick={useSelection}>Use text selected above</button>
        </Field>
        <Field label="Internal note (never public)" htmlFor={`n-${r.id}`} className="sm:col-span-2"><input id={`n-${r.id}`} className="input" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
      {error && <div className="mt-3"><Notice tone="error">{error}</Notice></div>}

      <div className="mt-4 flex flex-wrap gap-2">
        {(r.status === "PENDING" || r.status === "DRAFT") && <button className="btn-primary" disabled={busy} onClick={() => patch({ action: "publish", ...editorial }, "Published.")}>Publish</button>}
        {r.status === "PUBLISHED" && <button className="btn-secondary" disabled={busy} onClick={() => patch({ isFeatured: !r.isFeatured, ...editorial }, r.isFeatured ? "Unfeatured." : "Featured.")}>{r.isFeatured ? "Remove featured" : "Make featured"}</button>}
        <button className="btn-secondary" disabled={busy} onClick={() => patch(editorial, "Saved.")}>Save editorial</button>
        {(r.status === "PENDING" || r.status === "PUBLISHED") && <button className="btn-secondary" disabled={busy} onClick={() => patch({ action: "reject", ...editorial }, "Rejected and removed from the site.")}>Reject (spam / abuse)</button>}
        {r.status === "PUBLISHED" && <button className="btn-secondary" disabled={busy} onClick={() => patch({ action: "archive" }, "Removed from the site.")}>Remove from site</button>}
        {(r.status === "REJECTED" || r.status === "ARCHIVED") && <button className="btn-secondary" disabled={busy} onClick={() => patch({ action: "publish", ...editorial }, "Restored and live.")}>Restore</button>}
      </div>
    </article>
  );
}

function ReviewsTab({ teachers }: { teachers: Teacher[] }) {
  const [status, setStatus] = useState<string>("PUBLISHED");
  const [teacherId, setTeacherId] = useState("");
  const [message, setMessage] = useState("");
  const url = `/api/admin/german/reviews?status=${status}${teacherId ? `&teacherId=${teacherId}` : ""}`;
  const { data, error, loading, reload } = useApi<{ reviews: Review[]; counts: Record<string, number> }>(url);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {STATUS_FILTERS.map((s) => (
          <button key={s} onClick={() => setStatus(s)} aria-pressed={status === s} className={`rounded-full border px-3 py-1.5 text-[13px] font-medium ${status === s ? "border-ink-900 bg-ink-900 text-white" : "border-line bg-paper-raised"}`}>
            {s[0] + s.slice(1).toLowerCase()} <span className="tabular-nums opacity-70">{data?.counts?.[s] ?? 0}</span>
          </button>
        ))}
        <div className="ml-auto min-w-[200px]">
          <Select label="Teacher" value={teacherId} onChange={setTeacherId} options={[{ value: "", label: "All teachers" }, ...teachers.map((t) => ({ value: t.id, label: t.name }))]} />
        </div>
      </div>
      {message && <Notice tone="success">{message}</Notice>}
      {loading && !data ? <LoadingBlock rows={3} /> : error ? <ErrorState error={error} onRetry={reload} /> : !data?.reviews.length ? (
        <EmptyState title={`No ${status.toLowerCase()} reviews`} hint="Student reviews publish immediately and appear here." />
      ) : (
        data.reviews.map((r) => <ReviewCard key={`${r.id}-${r.status}-${r.isFeatured}`} r={r} onDone={(m) => { setMessage(m); reload(); }} />)
      )}
    </div>
  );
}

/* ───────────── Teachers ───────────── */

const emptyTeacher = { slug: "", name: "", imageUrl: "", imageAlt: "", headline: "", tagline: "", intro: "", philosophy: "", academicBackground: "", experience: "", approach: "", qualifications: "", specializations: "", levels: "", active: true, sortOrder: 0 };

function TeacherModal({ editing, open, onClose, onSaved }: { editing: Teacher | null; open: boolean; onClose: () => void; onSaved: () => void }) {
  const init = useMemo(() => editing
    ? { ...emptyTeacher, ...Object.fromEntries(Object.entries(editing).filter(([, v]) => typeof v === "string" || typeof v === "boolean" || typeof v === "number").map(([k, v]) => [k, v ?? ""])), qualifications: editing.qualifications.join("\n"), specializations: editing.specializations.join("\n"), levels: editing.levels.join("\n") }
    : emptyTeacher, [editing]);
  const [f, setF] = useState<typeof emptyTeacher>(init as typeof emptyTeacher);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k: keyof typeof emptyTeacher, v: string | boolean | number) => setF((p) => ({ ...p, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const body: Record<string, unknown> = {
      name: f.name, imageUrl: f.imageUrl, imageAlt: f.imageAlt, headline: f.headline, tagline: f.tagline, intro: f.intro, philosophy: f.philosophy,
      academicBackground: f.academicBackground, experience: f.experience, approach: f.approach, active: f.active, sortOrder: Number(f.sortOrder) || 0,
      qualifications: lines(f.qualifications), specializations: lines(f.specializations), levels: lines(f.levels),
    };
    try {
      if (editing) await apiFetch(`/api/admin/german/teachers/${editing.id}`, jsonInit("PATCH", body));
      else await apiFetch("/api/admin/german/teachers", jsonInit("POST", { ...body, slug: f.slug }));
      invalidateApi("/api/admin/german");
      onSaved(); onClose();
    } catch (x) { setError(errText(x)); } finally { setBusy(false); }
  }

  const text = (k: keyof typeof emptyTeacher, label: string, opts?: { area?: boolean; hint?: string; full?: boolean }) => (
    <Field label={label} htmlFor={`tf-${k}`} hint={opts?.hint} className={opts?.full ? "sm:col-span-2" : ""}>
      {opts?.area ? <textarea id={`tf-${k}`} className="input min-h-[84px]" value={String(f[k])} onChange={(e) => set(k, e.target.value)} /> : <input id={`tf-${k}`} className="input" value={String(f[k])} onChange={(e) => set(k, e.target.value)} />}
    </Field>
  );

  return (
    <Modal open={open} onClose={() => !busy && onClose()} size="xl" title={editing ? `Edit ${editing.name}` : "New teacher"}
      footer={<><button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Cancel</button><button type="submit" form="teacher-form" className="btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button></>}>
      <form id="teacher-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        {text("name", "Full name")}
        {editing ? <Field label="Slug (fixed)"><input className="input" value={editing.slug} readOnly /></Field> : text("slug", "Slug", { hint: "Lowercase, hyphens. Used in the profile URL and cannot change later." })}
        {text("imageUrl", "Photo URL", { hint: "A /path inside this site or an https:// link. Only use a real photograph." })}
        {text("imageAlt", "Photo description")}
        {text("headline", "Headline")}
        {text("tagline", "Tagline")}
        {text("intro", "Short introduction", { area: true, full: true })}
        {text("philosophy", "Teaching philosophy", { area: true, full: true })}
        {text("academicBackground", "Academic background", { area: true })}
        {text("experience", "Teaching experience", { area: true })}
        {text("approach", "Approach to language learning", { area: true, full: true })}
        {text("levels", "Levels taught (one per line)", { area: true })}
        {text("specializations", "Specializations (one per line)", { area: true })}
        {text("qualifications", "Qualifications (one per line)", { area: true, full: true })}
        <Field label="Visible on site"><Toggle checked={f.active} onChange={(v) => set("active", v)} label="Active" /></Field>
        <Field label="Sort order" htmlFor="tf-sort"><input id="tf-sort" type="number" className="input" value={f.sortOrder} onChange={(e) => set("sortOrder", Number(e.target.value))} /></Field>
        {error && <div className="sm:col-span-2"><Notice tone="error">{error}</Notice></div>}
        <p className="text-xs text-mute sm:col-span-2">Only fill what is true. Empty fields are simply not shown on the public profile.</p>
      </form>
    </Modal>
  );
}

function TeachersTab({ teachers, reload }: { teachers: Teacher[]; reload: () => void }) {
  const [modal, setModal] = useState<{ open: boolean; editing: Teacher | null }>({ open: false, editing: null });
  return (
    <div className="space-y-4">
      <div className="flex justify-end"><button className="btn-primary" onClick={() => setModal({ open: true, editing: null })}><Icon name="plus" size={16} /> New teacher</button></div>
      {!teachers.length ? <EmptyState title="No teachers in the database yet" hint="Until you add or seed teachers, the site shows its bundled content." /> : (
        <ul className="card divide-y divide-line">
          {teachers.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold">{t.name} {!t.active && <span className="ml-1 rounded-md bg-paper-sunk px-1.5 py-0.5 text-[11px]">Hidden</span>}</p>
                <p className="text-xs text-mute">/{t.slug} · {t.reviewCounts.PUBLISHED ?? 0} published · {t.reviewCounts.PENDING ?? 0} pending</p>
              </div>
              <button className="btn-secondary !min-h-[34px] text-xs" onClick={() => setModal({ open: true, editing: t })}>Edit</button>
            </li>
          ))}
        </ul>
      )}
      {modal.open && <TeacherModal key={modal.editing?.id ?? "new"} open editing={modal.editing} onClose={() => setModal({ open: false, editing: null })} onSaved={reload} />}
    </div>
  );
}

/* ───────────── Page ───────────── */

export default function AdminGermanPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Reviews");
  const { data, error, loading, reload } = useApi<{ teachers: Teacher[] }>("/api/admin/german/teachers");
  const teachers = data?.teachers ?? [];

  return (
    <div className="space-y-5">
      <PageHeader title="German classes" description="Teachers and student reviews. Reviews go live as soon as they are submitted; remove spam or abuse here afterwards, never a review just for being critical. Student-written text is never edited." />
      <div role="tablist" aria-label="German classes sections" className="flex gap-1 border-b border-line">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`-mb-px border-b-2 px-3 py-2 text-[14px] font-semibold ${tab === t ? "border-ink-900 text-ink-900" : "border-transparent text-mute"}`}>{t}</button>
        ))}
      </div>
      {loading && !data ? <LoadingBlock rows={3} /> : error ? <ErrorState error={error} onRetry={reload} /> : (
        <>
          {tab === "Reviews" && <ReviewsTab teachers={teachers} />}
          {tab === "Teachers" && <TeachersTab teachers={teachers} reload={reload} />}
        </>
      )}
    </div>
  );
}
