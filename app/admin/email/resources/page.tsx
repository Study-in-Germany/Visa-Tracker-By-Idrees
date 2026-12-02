"use client";

import { Suspense, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import PageHeader from "@/components/ui/PageHeader";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import Icon from "@/components/ui/Icon";
import { EmptyState, ErrorState, Notice, Skeleton } from "@/components/ui/States";
import MediaPicker from "@/components/admin/email/MediaPicker";
import { uploadResource } from "@/components/admin/email/upload";
import { fmtBytes, fmtDateTime } from "@/components/admin/email/shared";
import { invalidateApi, useApi } from "@/hooks/useApi";
import { apiFetch, jsonInit } from "@/lib/api";

type R = { id: string; slug: string; title: string; description: string | null; category: string | null; originalName: string; mime: string; size: number; sha256: string; thumbnailUrl: string | null; visibility: "PUBLIC" | "RESTRICTED"; downloadCount: number; createdAt: string; updatedAt: string; uploadedByEmail: string | null; pageUrl: string };
const inputCls = "w-full rounded-lg border border-line-strong bg-paper-raised px-2.5 py-1.5 text-[13px]";

function ResourcesInner() {
  const q = useSearchParams().get("q") ?? "";
  const [page, setPage] = useState(1);
  const { data, error, reload } = useApi<{ items: R[]; total: number; size: number }>(`/api/admin/email/resources?page=${page}&q=${encodeURIComponent(q.trim())}`);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [category, setCategory] = useState("");
  const [vis, setVis] = useState<"public" | "private">("public");
  const [thumb, setThumb] = useState("");
  const [pick, setPick] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [del, setDel] = useState<R | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  function choose(f: File | undefined) {
    if (!f) return;
    setFile(f);
    if (!title) setTitle(f.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
  }

  async function upload() {
    if (!file) return;
    setBusy(true);
    setMsg(null);
    try {
      await uploadResource(file, { title, description: desc || undefined, category: category || undefined, visibility: vis, thumbnailUrl: thumb || undefined }, setProgress);
      invalidateApi("/api/admin/email/resources");
      setOpen(false); setFile(null); setTitle(""); setDesc(""); setCategory(""); setThumb("");
      setMsg({ tone: "success", text: "Uploaded. The original file is stored unchanged and verified with a SHA-256 checksum." });
      reload();
    } catch (e: any) { setMsg({ tone: "error", text: e?.message || "Upload failed." }); } finally { setBusy(false); setProgress(0); }
  }

  async function edit(r: R) {
    const t = window.prompt("Title", r.title)?.trim();
    if (!t) return;
    const d = window.prompt("Short description", r.description || "") ?? r.description ?? "";
    try { await apiFetch(`/api/admin/email/resources/${r.id}`, jsonInit("PATCH", { title: t, description: d || null })); invalidateApi("/api/admin/email/resources"); reload(); } catch (e: any) { setMsg({ tone: "error", text: e?.message || "Could not update." }); }
  }

  return (
    <>
      <PageHeader title="Resource Library" actions={<Button size="sm" onClick={() => setOpen(true)}><Icon name="upload" size={14} /> Upload resource</Button>} />
      {msg && <div className="mb-3" role="status"><Notice tone={msg.tone}>{msg.text}</Notice></div>}

      {error && !data ? <div className="card"><ErrorState error={error} onRetry={reload} /></div> : !data ? <Skeleton className="h-48 w-full" /> : !data.items.length ? (
        <div className="card"><EmptyState title="No resources yet" hint="Upload a CV template, checklist or guide to share by email." action={<Button size="sm" onClick={() => setOpen(true)}>Upload resource</Button>} /></div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-[13px]">
            <thead className="border-b border-line bg-paper-sunk text-[11px] uppercase tracking-wide text-mute"><tr>{["Resource", "File", "Size", "Visibility", "Downloads", "Uploaded", ""].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {data.items.map((r) => (
                <tr key={r.id} className="border-b border-line align-middle last:border-0">
                  <td className="max-w-[260px] px-3 py-2"><span className="block truncate font-semibold">{r.title}</span><span className="block truncate text-xs text-mute">{r.description || "No description"}</span></td>
                  <td className="max-w-[170px] px-3"><span className="block truncate">{r.originalName}</span><span className="block truncate text-[11px] text-mute" title={r.sha256}>SHA-256 {r.sha256.slice(0, 12)}…</span></td>
                  <td className="whitespace-nowrap px-3 tabular-nums">{fmtBytes(r.size)}</td>
                  <td className="px-3">{r.visibility === "PUBLIC" ? "Public" : "Restricted"}</td>
                  <td className="px-3 tabular-nums" title="Counts download requests; automated requests may be included">{r.downloadCount.toLocaleString("en-US")}</td>
                  <td className="whitespace-nowrap px-3 text-xs text-mute">{fmtDateTime(r.createdAt)}<span className="block">{r.uploadedByEmail || ""}</span></td>
                  <td className="px-2"><div className="flex justify-end gap-0.5 whitespace-nowrap">
                    <button type="button" className="rounded-md px-2 py-1 text-xs font-medium hover:bg-paper-sunk" onClick={() => { void navigator.clipboard?.writeText(r.pageUrl); setMsg({ tone: "success", text: "Page link copied." }); }}>Copy link</button>
                    <a href={`/resources/${r.slug}`} target="_blank" rel="noreferrer" className="rounded-md px-2 py-1 text-xs font-medium hover:bg-paper-sunk">Open</a>
                    <button type="button" className="rounded-md px-2 py-1 text-xs font-medium hover:bg-paper-sunk" onClick={() => edit(r)}>Edit</button>
                    <button type="button" className="rounded-md px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 dark:hover:bg-red-500/10" onClick={() => setDel(r)}>Delete</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && data.total > data.size && <div className="mt-3 flex items-center justify-end gap-2 text-xs text-mute"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>Page {page} of {Math.ceil(data.total / data.size)}<Button size="sm" variant="outline" disabled={page * data.size >= data.total} onClick={() => setPage((p) => p + 1)}>Next</Button></div>}

      <Modal open={open} onClose={() => !busy && setOpen(false)} title="Upload resource" footer={<><Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button><Button onClick={upload} loading={busy} disabled={!file || !title.trim()}>Upload</Button></>}>
        <div className="space-y-3">
          <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); choose(e.dataTransfer.files[0]); }} className="grid place-items-center rounded-xl border-2 border-dashed border-line-strong p-5 text-center">
            <p className="text-sm">{file ? <><strong>{file.name}</strong> · {fmtBytes(file.size)}</> : "Drag a file here"}</p>
            <Button size="sm" variant="secondary" className="mt-2" onClick={() => fileInput.current?.click()}>Choose file</Button>
            <input ref={fileInput} type="file" className="hidden" accept=".pdf,.doc,.docx,.xlsx,.pptx,.zip,.txt,.md,.csv" onChange={(e) => choose(e.target.files?.[0])} />
            <p className="mt-2 text-xs text-mute">PDF, Word, Excel, PowerPoint, ZIP, TXT, Markdown or CSV. Stored byte for byte; never compressed or converted.</p>
          </div>
          <label className="block text-[13px] font-medium">Title<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} className={`${inputCls} mt-1`} /></label>
          <label className="block text-[13px] font-medium">Short explanation<textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={2} maxLength={600} className={`${inputCls} mt-1`} /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-[13px] font-medium">Category<input value={category} onChange={(e) => setCategory(e.target.value)} maxLength={60} className={`${inputCls} mt-1`} /></label>
            <label className="block text-[13px] font-medium">Visibility<select value={vis} onChange={(e) => setVis(e.target.value as "public" | "private")} className={`${inputCls} mt-1`}><option value="public">Public: anyone with the link</option><option value="private">Restricted: signed-in users only</option></select></label>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => setPick(true)}>{thumb ? "Change thumbnail" : "Add thumbnail"}</Button>
            {thumb && <>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={thumb} alt="Thumbnail" className="h-10 w-8 rounded border border-line object-cover" /><button type="button" className="text-xs underline" onClick={() => setThumb("")}>Remove</button></>}
          </div>
          {busy && <div className="h-1.5 overflow-hidden rounded-full bg-paper-sunk"><div className="h-full bg-ink-800 transition-all" style={{ width: `${progress * 100}%` }} /></div>}
        </div>
      </Modal>
      <MediaPicker open={pick} onClose={() => setPick(false)} onPick={(i) => setThumb(i.url)} />
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} title="Delete this resource?" message={del ? `“${del.title}” and its page will stop working. Emails already sent will link to a missing page.` : ""} confirmLabel="Delete" onConfirm={async () => { if (del) { await apiFetch(`/api/admin/email/resources/${del.id}`, { method: "DELETE" }); invalidateApi("/api/admin/email/resources"); reload(); } }} />
    </>
  );
}

export default function ResourcesPage() {
  return <Suspense fallback={null}><ResourcesInner /></Suspense>;
}
