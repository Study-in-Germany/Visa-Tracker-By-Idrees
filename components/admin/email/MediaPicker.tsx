"use client";

import { useRef, useState } from "react";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import { Notice, Skeleton } from "@/components/ui/States";
import { invalidateApi, useApi } from "@/hooks/useApi";
import { safeUrl } from "@/lib/broadcast/blocks";
import { uploadImage } from "./upload";

export type PickedImage = { url: string; alt?: string; ratio?: number };

type Asset = { id: string; url: string; name: string; width: number | null; height: number | null; alt: string | null };

/** Image picker: upload (direct to object storage), pick from the library, or use an external HTTPS URL. */
export default function MediaPicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (img: PickedImage) => void }) {
  const [tab, setTab] = useState<"library" | "upload" | "url">("library");
  const [page, setPage] = useState(1);
  const { data, loading } = useApi<{ items: Asset[]; total: number; size: number }>(open ? `/api/admin/email/assets?page=${page}` : null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [url, setUrl] = useState("");
  const [alt, setAlt] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function upload(files: FileList | File[]) {
    const file = Array.from(files)[0];
    if (!file) return;
    setBusy(true);
    setError("");
    setProgress(0);
    try {
      const a = await uploadImage(file, alt || undefined, setProgress);
      invalidateApi("/api/admin/email/assets");
      onPick({ url: a.url, alt: a.alt || alt || "", ratio: a.width && a.height ? a.height / a.width : undefined });
      onClose();
    } catch (e: any) {
      setError(e?.message || "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  const tabs = [["library", "Library"], ["upload", "Upload"], ["url", "From a link"]] as const;
  return (
    <Modal open={open} onClose={onClose} title="Choose an image" size="lg">
      <div role="tablist" aria-label="Image source" className="mb-3 flex gap-1 border-b border-line">
        {tabs.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)} className={`-mb-px border-b-2 px-3 py-2 text-[13px] font-medium ${tab === k ? "border-ink-900 text-ink-900" : "border-transparent text-mute hover:text-ink-800"}`}>{l}</button>
        ))}
      </div>
      {error && <div className="mb-3"><Notice tone="error">{error}</Notice></div>}

      {tab === "library" && (
        <div>
          {loading && !data ? <Skeleton className="h-40 w-full" /> : !data?.items.length ? (
            <p className="py-8 text-center text-sm text-mute">No images yet. Upload one to get started.</p>
          ) : (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {data.items.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => { onPick({ url: a.url, alt: a.alt || "", ratio: a.width && a.height ? a.height / a.width : undefined }); onClose(); }} className="group block w-full overflow-hidden rounded-lg border border-line text-left hover:border-ink-600">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={a.url} alt={a.alt || a.name} loading="lazy" className="aspect-[4/3] w-full bg-paper-sunk object-contain" />
                    <span className="block truncate px-1.5 py-1 text-[11px] text-mute">{a.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {data && data.total > data.size && (
            <div className="mt-3 flex items-center justify-between text-xs text-mute">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <span>Page {page} of {Math.ceil(data.total / data.size)}</span>
              <Button size="sm" variant="outline" disabled={page * data.size >= data.total} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          )}
        </div>
      )}

      {tab === "upload" && (
        <div className="space-y-3">
          <label className="block text-[13px] font-medium">Alt text <span className="font-normal text-mute">(describes the image when it is blocked)</span>
            <input value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={300} className="mt-1 w-full rounded-lg border border-line-strong bg-paper-raised px-3 py-2 text-sm" />
          </label>
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); void upload(e.dataTransfer.files); }}
            className="grid place-items-center rounded-xl border-2 border-dashed border-line-strong p-8 text-center"
          >
            <Icon name="upload" size={22} className="text-mute" />
            <p className="mt-2 text-sm">Drag an image here, or</p>
            <Button size="sm" variant="secondary" className="mt-2" onClick={() => input.current?.click()} loading={busy}>Choose file</Button>
            <input ref={input} type="file" accept="image/jpeg,image/png,image/gif,image/webp" className="hidden" onChange={(e) => e.target.files && void upload(e.target.files)} />
            <p className="mt-3 text-xs text-mute">JPEG, PNG, GIF or WebP. The original is kept as uploaded. A sharp 2x email version is created automatically.</p>
            {busy && <p className="mt-2 text-xs tabular-nums">{Math.round(progress * 100)}%</p>}
          </div>
        </div>
      )}

      {tab === "url" && (
        <div className="space-y-3">
          <label className="block text-[13px] font-medium">Image address (HTTPS)
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" className="mt-1 w-full rounded-lg border border-line-strong bg-paper-raised px-3 py-2 text-sm" />
          </label>
          <label className="block text-[13px] font-medium">Alt text
            <input value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={300} className="mt-1 w-full rounded-lg border border-line-strong bg-paper-raised px-3 py-2 text-sm" />
          </label>
          <p className="text-xs text-mute">The link must stay online permanently. It is checked for reachability before sending. Prefer uploading so the image lives in your own storage.</p>
          <Button disabled={!/^https:\/\//i.test(url) || !safeUrl(url)} onClick={() => { onPick({ url: safeUrl(url), alt }); onClose(); }}>Use this image</Button>
        </div>
      )}
    </Modal>
  );
}
