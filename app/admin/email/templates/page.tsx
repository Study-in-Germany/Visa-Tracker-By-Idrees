"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import PageHeader from "@/components/ui/PageHeader";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { ErrorState, Notice, Skeleton } from "@/components/ui/States";
import { TemplateThumb } from "@/components/admin/email/shared";
import HeaderFilters, { FilterGroup } from "@/components/admin/email/HeaderFilters";
import { invalidateApi, useApi } from "@/hooks/useApi";
import { apiFetch, jsonInit } from "@/lib/api";

type T = { id: string; name: string; category: string; description?: string | null; thumb: string[]; system: boolean };

function TemplatesInner() {
  const router = useRouter();
  const { data, error, reload } = useApi<{ categories: string[]; templates: T[] }>("/api/admin/email/templates");
  const q = useSearchParams().get("q") ?? "";
  const [cat, setCat] = useState("");
  const [del, setDel] = useState<T | null>(null);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const shown = useMemo(() => (data?.templates ?? []).filter((t) => (!cat || t.category === cat) && (!q || `${t.name} ${t.category} ${t.description ?? ""}`.toLowerCase().includes(q.toLowerCase()))), [data, q, cat]);

  async function duplicate(t: T) {
    try {
      const full = await apiFetch<{ content: unknown }>(`/api/admin/email/templates/${encodeURIComponent(t.id)}`);
      await apiFetch("/api/admin/email/templates", jsonInit("POST", { name: `${t.name} (copy)`, category: t.category, description: t.description, content: full.content }));
      invalidateApi("/api/admin/email/templates");
      setMsg({ tone: "success", text: t.system ? "Saved to your templates. You can now edit and rename it." : "Template duplicated." });
      reload();
    } catch (e: any) { setMsg({ tone: "error", text: e?.message || "Could not duplicate." }); }
  }
  async function rename(t: T) {
    const name = window.prompt("Template name", t.name)?.trim();
    if (!name || name === t.name) return;
    try { await apiFetch(`/api/admin/email/templates/${t.id}`, jsonInit("PATCH", { name })); invalidateApi("/api/admin/email/templates"); reload(); } catch (e: any) { setMsg({ tone: "error", text: e?.message || "Could not rename." }); }
  }

  return (
    <>
      <PageHeader title="Templates" actions={<Link href="/admin/email/compose" className="btn-primary">Blank broadcast</Link>} />
      {msg && <div className="mb-3" role="status"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      <HeaderFilters value={{ cat }} empty={{ cat: "" }} activeCount={cat ? 1 : 0} onApply={(v) => setCat(v.cat)}>
        {(d, set) => <FilterGroup label="Category" value={d.cat} onChange={(c) => set({ cat: c })} options={[{ v: "", l: "All" }, ...(data?.categories ?? []).map((c) => ({ v: c, l: c }))]} />}
      </HeaderFilters>
      {error && !data ? <div className="card"><ErrorState error={error} onRetry={reload} /></div> : !data ? <Skeleton className="h-64 w-full" /> : (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {shown.map((t) => (
            <li key={t.id} className="card flex flex-col p-2.5">
              <TemplateThumb rows={t.thumb} />
              <p className="mt-2 truncate text-[13px] font-semibold">{t.name}</p>
              <p className="truncate text-[11px] text-mute">{t.category}{!t.system && " · Yours"}</p>
              {t.description && <p className="mt-1 line-clamp-2 text-[12px] text-ink-700">{t.description}</p>}
              <div className="mt-auto flex flex-wrap gap-1 pt-2">
                <Button size="sm" onClick={() => router.push(`/admin/email/compose?template=${encodeURIComponent(t.id)}`)}>Use</Button>
                <Button size="sm" variant="outline" onClick={() => duplicate(t)}>{t.system ? "Save copy" : "Duplicate"}</Button>
                {!t.system && <Button size="sm" variant="ghost" onClick={() => rename(t)}>Rename</Button>}
                {!t.system && <Button size="sm" variant="ghost" className="text-red-700" onClick={() => setDel(t)}>Delete</Button>}
              </div>
            </li>
          ))}
          {!shown.length && <li className="col-span-full py-10 text-center text-sm text-mute">No templates match.</li>}
        </ul>
      )}
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} title="Delete template?" message={del ? `“${del.name}” will be removed. Campaigns already created from it are not affected.` : ""} confirmLabel="Delete" onConfirm={async () => { if (del) { await apiFetch(`/api/admin/email/templates/${del.id}`, { method: "DELETE" }); invalidateApi("/api/admin/email/templates"); reload(); } }} />
    </>
  );
}

export default function TemplatesPage() {
  return <Suspense fallback={null}><TemplatesInner /></Suspense>;
}
