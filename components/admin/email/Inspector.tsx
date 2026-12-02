"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import Icon from "@/components/ui/Icon";
import { useApi } from "@/hooks/useApi";
import { BLOCK_LABELS, FONT_STACKS, type BlockStyle, type EmailBlock, type EmailDoc, type EmailDocSettings } from "@/lib/broadcast/blocks";
import { fmtBytes } from "./shared";
import MediaPicker from "./MediaPicker";
import RichField, { VariableMenu } from "./RichField";

const input = "w-full rounded-lg border border-line-strong bg-paper-raised px-2.5 py-1.5 text-[13px] focus:border-ink-600 focus:outline-none focus:ring-1 focus:ring-ink-600";

function Row({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-mute">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-mute">{hint}</span>}
    </label>
  );
}

function Seg<T extends string | number>({ value, options, onChange, label }: { value: T | undefined; options: { v: T; l: React.ReactNode; t?: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex overflow-hidden rounded-lg border border-line-strong">
      {options.map((o) => (
        <button key={String(o.v)} type="button" title={o.t} aria-pressed={value === o.v} onClick={() => onChange(o.v)} className={`min-h-[30px] min-w-[34px] px-2 text-[12px] font-medium ${value === o.v ? "bg-ink-800 text-paper-raised" : "bg-paper-raised text-ink-800 hover:bg-[rgb(var(--hover))]"}`}>{o.l}</button>
      ))}
    </div>
  );
}

function Color({ value, onChange, label }: { value: string | undefined; onChange: (v: string | undefined) => void; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <input type="color" aria-label={label} value={value || "#000000"} onChange={(e) => onChange(e.target.value)} className="h-8 w-10 cursor-pointer rounded border border-line-strong bg-transparent p-0.5" />
      <span className="text-[12px] tabular-nums text-mute">{value || "default"}</span>
      {value && <button type="button" onClick={() => onChange(undefined)} className="text-[11px] text-mute underline">reset</button>}
    </div>
  );
}

function Range({ value, min, max, step = 1, onChange, unit = "px", label }: { value: number; min: number; max: number; step?: number; onChange: (v: number) => void; unit?: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-1.5 flex-1 accent-slate-800 dark:accent-white" />
      <span className="w-12 text-right text-[12px] tabular-nums text-mute">{value}{unit}</span>
    </div>
  );
}

type Resource = { id: string; slug: string; title: string; description: string | null; originalName: string; size: number; mime: string; thumbnailUrl: string | null; pageUrl: string; visibility: string };

function ResourcePicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (r: Resource) => void }) {
  const { data, loading } = useApi<{ items: Resource[] }>(open ? "/api/admin/email/resources?page=1" : null);
  return (
    <Modal open={open} onClose={onClose} title="Choose a resource" size="md">
      {loading && !data ? <p className="py-6 text-center text-sm text-mute">Loading…</p> : !data?.items.length ? (
        <p className="py-6 text-center text-sm text-mute">No resources yet. Upload files in the Resource Library first.</p>
      ) : (
        <ul className="divide-y divide-line">
          {data.items.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => { onPick(r); onClose(); }} className="flex w-full items-center gap-3 px-1 py-2.5 text-left hover:bg-[rgb(var(--hover))]">
                <Icon name="file" size={18} className="shrink-0 text-mute" />
                <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold">{r.title}</span><span className="block truncate text-xs text-mute">{r.originalName} · {fmtBytes(r.size)} · {r.visibility === "PUBLIC" ? "Public" : "Restricted"}</span></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

type Props = {
  block: EmailBlock | null;
  doc: EmailDoc;
  onStyle: (patch: Partial<BlockStyle>) => void;
  onProps: (patch: Record<string, any>) => void;
  onSettings: (patch: Partial<EmailDocSettings>) => void;
  /** Show rich-text editors here (phones, where there is no inline canvas editor). */
  inlineEditors: boolean;
};

export default function Inspector({ block, doc, onStyle, onProps, onSettings, inlineEditors }: Props) {
  const [media, setMedia] = useState<null | { target: string }>(null);
  const [resPick, setResPick] = useState(false);

  if (!block) {
    const s = doc.settings;
    return (
      <div className="space-y-3">
        <p className="text-[13px] font-semibold">Email appearance</p>
        <Row label="Width"><Range label="Email width" value={s.width} min={480} max={680} step={10} onChange={(v) => onSettings({ width: v })} /></Row>
        <Row label="Font"><select aria-label="Font" className={input} value={s.fontFamily} onChange={(e) => onSettings({ fontFamily: e.target.value })}>{FONT_STACKS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}</select></Row>
        <Row label="Background"><Color label="Page background" value={s.pageBackground} onChange={(v) => v && onSettings({ pageBackground: v })} /></Row>
        <Row label="Email background"><Color label="Email background" value={s.contentBackground} onChange={(v) => v && onSettings({ contentBackground: v })} /></Row>
        <Row label="Text color"><Color label="Text color" value={s.textColor} onChange={(v) => v && onSettings({ textColor: v })} /></Row>
        <Row label="Link color"><Color label="Link color" value={s.linkColor} onChange={(v) => v && onSettings({ linkColor: v })} /></Row>
        <p className="rounded-lg bg-paper-sunk p-2.5 text-[12px] text-mute">Select a block on the canvas to change its settings.</p>
      </div>
    );
  }

  const p = block.props;
  const s = block.style;
  const t = block.type;
  const hasAlign = ["heading", "richtext", "image", "imageCaption", "button", "link", "download", "signature", "social", "logo", "footer", "announcement"].includes(t);
  const hasText = ["heading", "richtext", "list", "announcement", "signature", "button", "columns"].includes(t);
  const hasBg = ["heading", "richtext", "announcement", "resourceCard", "list", "signature"].includes(t) || t === "button";

  return (
    <div className="space-y-3.5">
      <p className="text-[13px] font-semibold">{BLOCK_LABELS[t]} settings</p>

      {t === "heading" && (
        <>
          <Row label="Text">
            <div className="flex gap-1"><input aria-label="Heading text" className={input} value={p.text} onChange={(e) => onProps({ text: e.target.value })} maxLength={300} /><VariableMenu onPick={(tok) => onProps({ text: `${p.text}${tok}` })} /></div>
          </Row>
          <Row label="Level"><Seg label="Heading level" value={p.level} onChange={(v) => onProps({ level: v })} options={[{ v: 1, l: "H1" }, { v: 2, l: "H2" }, { v: 3, l: "H3" }]} /></Row>
        </>
      )}

      {(t === "richtext") && inlineEditors && <RichField label="Text" value={p.html} onChange={(html) => onProps({ html })} />}
      {(t === "richtext") && !inlineEditors && <p className="rounded-lg bg-paper-sunk p-2.5 text-[12px] text-mute">Click the text on the canvas to edit it.</p>}

      {(t === "image" || t === "imageCaption") && (
        <>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => setMedia({ target: "src" })}>{p.src ? "Replace image" : "Choose image"}</Button>
            {p.src && <Button size="sm" variant="ghost" onClick={() => onProps({ src: "" })}>Remove</Button>}
          </div>
          <Row label="Alt text" hint="Shown when images are blocked. Describe the image."><input className={input} value={p.alt} maxLength={300} onChange={(e) => onProps({ alt: e.target.value })} /></Row>
          {t === "imageCaption" && <Row label="Caption"><input className={input} value={p.caption} maxLength={400} onChange={(e) => onProps({ caption: e.target.value })} /></Row>}
          <Row label="Link (optional)"><input className={input} placeholder="https://" value={p.href} onChange={(e) => onProps({ href: e.target.value })} /></Row>
          <Row label="Presentation"><Seg label="Image fit" value={p.fit} onChange={(v) => onProps({ fit: v })} options={[{ v: "contain", l: "Whole image" }, { v: "cover", l: "Cropped" }]} /></Row>
          {p.fit === "cover" && <Row label="Height"><Range label="Image height ratio" unit="%" min={20} max={100} step={5} value={Math.round((p.ratio ?? 0.5) * 100)} onChange={(v) => onProps({ ratio: v / 100 })} /></Row>}
          <Row label="Width"><Range label="Image width" unit="%" min={20} max={100} step={5} value={s.width ?? 100} onChange={(v) => onStyle({ width: v })} /></Row>
        </>
      )}

      {t === "button" && (
        <>
          <Row label="Label"><input className={input} value={p.label} maxLength={120} onChange={(e) => onProps({ label: e.target.value })} /></Row>
          <Row label="Link destination"><input className={input} placeholder="https://" value={p.href} onChange={(e) => onProps({ href: e.target.value })} /></Row>
          <Row label="Button color"><Color label="Button color" value={s.background} onChange={(v) => onStyle({ background: v })} /></Row>
          <Row label="Label color"><Color label="Button label color" value={s.color} onChange={(v) => onStyle({ color: v })} /></Row>
          <Row label="Corner radius"><Range label="Corner radius" min={0} max={24} value={p.radius ?? 6} onChange={(v) => onProps({ radius: v })} /></Row>
          <Row label="Width"><Range label="Button width" unit="%" min={30} max={100} step={5} value={s.width ?? 100} onChange={(v) => onStyle({ width: v })} /></Row>
        </>
      )}

      {(t === "link" || t === "download") && (
        <>
          <Row label="Label"><input className={input} value={p.label} maxLength={200} onChange={(e) => onProps({ label: e.target.value })} /></Row>
          <Row label="Link destination"><input className={input} placeholder="https://" value={p.href} onChange={(e) => onProps({ href: e.target.value })} /></Row>
          {t === "download" && <Row label="File info"><input className={input} value={p.meta} maxLength={80} onChange={(e) => onProps({ meta: e.target.value })} placeholder="PDF · 1.2 MB" /></Row>}
          {t === "download" && <Button size="sm" variant="secondary" onClick={() => setResPick(true)}>Pick from Resource Library</Button>}
        </>
      )}

      {t === "resourceCard" && (
        <>
          <Button size="sm" variant="secondary" onClick={() => setResPick(true)}>Pick from Resource Library</Button>
          <Row label="Title"><input className={input} value={p.title} maxLength={200} onChange={(e) => onProps({ title: e.target.value })} /></Row>
          <Row label="Description"><textarea className={input} rows={3} value={p.description} maxLength={600} onChange={(e) => onProps({ description: e.target.value })} /></Row>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => setMedia({ target: "thumbnail" })}>{p.thumbnail ? "Replace thumbnail" : "Add thumbnail"}</Button>
            {p.thumbnail && <Button size="sm" variant="ghost" onClick={() => onProps({ thumbnail: "" })}>Remove</Button>}
          </div>
          <Row label="Button label"><input className={input} value={p.buttonLabel} maxLength={80} onChange={(e) => onProps({ buttonLabel: e.target.value })} /></Row>
          <Row label="Link destination" hint="Resource buttons open the resource page, never a direct download."><input className={input} value={p.href} onChange={(e) => onProps({ href: e.target.value })} /></Row>
        </>
      )}

      {t === "columns" && (
        <>
          <Row label="Columns"><Seg label="Column count" value={(p.columns || []).length} onChange={(n) => { const cols = [...(p.columns || [])]; while (cols.length < n) cols.push({ heading: "New", html: "<p>Column text</p>" }); onProps({ columns: cols.slice(0, n) }); }} options={[{ v: 1, l: "1" }, { v: 2, l: "2" }, { v: 3, l: "3" }]} /></Row>
          {(p.columns || []).map((c: any, i: number) => (
            <div key={i} className="space-y-2 rounded-lg border border-line p-2.5">
              <p className="text-[11px] font-semibold uppercase text-mute">Column {i + 1}</p>
              <input aria-label={`Column ${i + 1} heading`} className={input} placeholder="Heading" value={c.heading || ""} onChange={(e) => onProps({ columns: p.columns.map((x: any, j: number) => (j === i ? { ...x, heading: e.target.value } : x)) })} />
              <RichField label={`Column ${i + 1} text`} value={c.html} onChange={(html) => onProps({ columns: p.columns.map((x: any, j: number) => (j === i ? { ...x, html } : x)) })} />
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => setMedia({ target: `col:${i}` })}>{c.image ? "Replace image" : "Add image"}</Button>
                {c.image && <Button size="sm" variant="ghost" onClick={() => onProps({ columns: p.columns.map((x: any, j: number) => (j === i ? { ...x, image: "" } : x)) })}>Remove</Button>}
              </div>
            </div>
          ))}
        </>
      )}

      {t === "list" && (
        <>
          <Row label="Type"><Seg label="List type" value={p.ordered ? "n" : "b"} onChange={(v) => onProps({ ordered: v === "n" })} options={[{ v: "b", l: "Bulleted" }, { v: "n", l: "Numbered" }]} /></Row>
          <Row label="Items" hint="One item per line."><textarea className={input} rows={5} value={(p.items || []).join("\n")} onChange={(e) => onProps({ items: e.target.value.split("\n").slice(0, 30) })} /></Row>
        </>
      )}

      {t === "announcement" && (
        <>
          <Row label="Title"><input className={input} value={p.title} maxLength={200} onChange={(e) => onProps({ title: e.target.value })} /></Row>
          {inlineEditors && <RichField label="Highlight text" value={p.html} onChange={(html) => onProps({ html })} />}
          {!inlineEditors && <p className="rounded-lg bg-paper-sunk p-2.5 text-[12px] text-mute">Click the text on the canvas to edit it.</p>}
        </>
      )}

      {t === "signature" && (
        <>
          <Row label="Closing line"><input className={input} value={p.prefix} maxLength={120} onChange={(e) => onProps({ prefix: e.target.value })} /></Row>
          <Row label="Name"><input className={input} value={p.name} maxLength={120} onChange={(e) => onProps({ name: e.target.value })} /></Row>
          <Row label="Role / line"><input className={input} value={p.role} maxLength={160} onChange={(e) => onProps({ role: e.target.value })} /></Row>
        </>
      )}

      {t === "social" && (
        <div className="space-y-2">
          {(p.links || []).map((l: any, i: number) => (
            <div key={i} className="flex gap-1.5">
              <input aria-label="Network name" className={`${input} !w-24`} value={l.network} maxLength={30} onChange={(e) => onProps({ links: p.links.map((x: any, j: number) => (j === i ? { ...x, network: e.target.value } : x)) })} />
              <input aria-label="Profile address" className={input} placeholder="https://" value={l.url} onChange={(e) => onProps({ links: p.links.map((x: any, j: number) => (j === i ? { ...x, url: e.target.value } : x)) })} />
              <button type="button" aria-label="Remove link" onClick={() => onProps({ links: p.links.filter((_: any, j: number) => j !== i) })} className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-mute hover:bg-paper-sunk"><Icon name="close" size={14} /></button>
            </div>
          ))}
          {(p.links || []).length < 8 && <Button size="sm" variant="ghost" onClick={() => onProps({ links: [...(p.links || []), { network: "Website", url: "https://" }] })}>Add link</Button>}
        </div>
      )}

      {t === "logo" && (
        <>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => setMedia({ target: "src" })}>{p.src ? "Replace logo" : "Choose logo image"}</Button>
            {p.src && <Button size="sm" variant="ghost" onClick={() => onProps({ src: "" })}>Use text</Button>}
          </div>
          {!p.src && <Row label="Wordmark text"><input className={input} value={p.text} maxLength={80} onChange={(e) => onProps({ text: e.target.value })} /></Row>}
          <Row label="Link (optional)"><input className={input} placeholder="https://" value={p.href} onChange={(e) => onProps({ href: e.target.value })} /></Row>
          {p.src && <Row label="Width"><Range label="Logo width" unit="%" min={10} max={80} step={5} value={s.width ?? 30} onChange={(v) => onStyle({ width: v })} /></Row>}
        </>
      )}

      {t === "footer" && (
        <>
          <Row label="Note"><textarea className={input} rows={2} value={p.note} maxLength={400} onChange={(e) => onProps({ note: e.target.value })} /></Row>
          <Row label="Postal address (optional)"><textarea className={input} rows={2} value={p.address} maxLength={300} onChange={(e) => onProps({ address: e.target.value })} /></Row>
          <p className="rounded-lg bg-paper-sunk p-2.5 text-[12px] text-mute">Unsubscribe and preference links are added automatically and can not be removed.</p>
        </>
      )}

      {t === "spacer" && <Row label="Height"><Range label="Spacer height" min={4} max={120} value={p.height} onChange={(v) => onProps({ height: v })} /></Row>}
      {t === "divider" && <Row label="Line color"><Color label="Divider color" value={s.color} onChange={(v) => onStyle({ color: v })} /></Row>}

      {(hasText && t !== "button") && (
        <>
          {t !== "list" && t !== "signature" && t !== "columns" && <Row label="Font size"><Range label="Font size" min={11} max={40} value={s.fontSize ?? (t === "heading" ? 24 : 16)} onChange={(v) => onStyle({ fontSize: v })} /></Row>}
          {(t === "heading" || t === "richtext") && <Row label="Weight"><Seg label="Font weight" value={s.fontWeight ?? (t === "heading" ? 700 : 400)} onChange={(v) => onStyle({ fontWeight: v })} options={[{ v: 400, l: "Regular" }, { v: 600, l: "Semibold" }, { v: 700, l: "Bold" }]} /></Row>}
          <Row label="Text color"><Color label="Text color" value={s.color} onChange={(v) => onStyle({ color: v })} /></Row>
        </>
      )}
      {hasBg && t !== "button" && <Row label="Background"><Color label="Background color" value={s.background} onChange={(v) => onStyle({ background: v })} /></Row>}
      {hasAlign && <Row label="Alignment"><Seg label="Alignment" value={s.align} onChange={(v) => onStyle({ align: v })} options={[{ v: "left", l: "Left" }, { v: "center", l: "Center" }, { v: "right", l: "Right" }]} /></Row>}
      {t !== "spacer" && <Row label="Space above"><Range label="Space above" min={0} max={80} value={s.spacing ?? 12} onChange={(v) => onStyle({ spacing: v })} /></Row>}
      {["announcement", "resourceCard", "richtext", "heading", "list"].includes(t) && s.background && <Row label="Padding"><Range label="Padding" min={0} max={48} value={s.padding ?? 0} onChange={(v) => onStyle({ padding: v })} /></Row>}

      <MediaPicker
        open={!!media}
        onClose={() => setMedia(null)}
        onPick={(img) => {
          const target = media?.target;
          if (target === "src") onProps({ src: img.url, alt: p.alt || img.alt || "", ...(img.ratio ? { ratio: Math.min(1, Math.max(0.2, img.ratio)) } : {}) });
          else if (target === "thumbnail") onProps({ thumbnail: img.url, thumbnailAlt: img.alt || p.thumbnailAlt || "" });
          else if (target?.startsWith("col:")) { const i = Number(target.slice(4)); onProps({ columns: p.columns.map((x: any, j: number) => (j === i ? { ...x, image: img.url, imageAlt: img.alt || "" } : x)) }); }
        }}
      />
      <ResourcePicker
        open={resPick}
        onClose={() => setResPick(false)}
        onPick={(r) => {
          if (t === "download") onProps({ label: `Download: ${r.title}`, href: r.pageUrl, meta: `${r.originalName.split(".").pop()?.toUpperCase()} · ${fmtBytes(r.size)}`, resourceId: r.id });
          else onProps({ title: r.title, description: r.description || p.description, href: r.pageUrl, thumbnail: r.thumbnailUrl || p.thumbnail, resourceId: r.id });
        }}
      />
    </div>
  );
}
