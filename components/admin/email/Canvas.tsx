"use client";

import { useMemo, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import { BLOCK_LABELS, BLOCK_TYPES, type BlockType, type EmailBlock, type EmailDoc } from "@/lib/broadcast/blocks";
import { renderBlockPreview } from "@/lib/broadcast/render";
import { SAMPLE_RECIPIENT, type RecipientVars } from "@/lib/broadcast/personalize";
import RichField from "./RichField";

const GLYPH: Record<BlockType, string> = {
  heading: "H", richtext: "¶", image: "▨", imageCaption: "▤", columns: "▥", button: "▭", link: "↗", resourceCard: "▣", download: "⇩", divider: "—",
  spacer: "↕", list: "≡", announcement: "❝", signature: "✍", social: "@", logo: "◎", footer: "⎯",
};

/** Block palette, shown in the right panel (desktop) or in a bottom sheet (phones). */
export function BlockPalette({ onAdd, onImport }: { onAdd: (t: BlockType) => void; onImport: () => void }) {
  return (
    <div>
      <p className="mb-2 text-[13px] font-semibold">Add blocks</p>
      <div className="grid grid-cols-2 gap-1.5">
        {BLOCK_TYPES.filter((t) => t !== "footer").map((t) => (
          <button key={t} type="button" onClick={() => onAdd(t)} className="flex min-h-[40px] items-center gap-2 rounded-lg border border-line bg-paper-raised px-2 text-left text-[12px] font-medium hover:border-ink-600 hover:bg-[rgb(var(--hover))]">
            <span aria-hidden="true" className="grid h-6 w-6 shrink-0 place-items-center rounded bg-paper-sunk text-[13px] text-ink-700">{GLYPH[t]}</span>
            <span className="truncate">{BLOCK_LABELS[t]}</span>
          </button>
        ))}
      </div>
      <button type="button" onClick={onImport} className="mt-2 w-full rounded-lg border border-dashed border-line-strong px-2 py-2 text-[12px] font-medium text-ink-700 hover:bg-[rgb(var(--hover))]">Paste Markdown or text…</button>
    </div>
  );
}

type Props = {
  doc: EmailDoc;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onProps: (id: string, patch: Record<string, any>, coalesce?: boolean) => void;
  onMove: (from: number, to: number) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  width: number;
  recipient?: RecipientVars;
  previewText?: string;
  /** Inline text editing on the canvas (disabled in read-only previews). */
  editable?: boolean;
};

export default function Canvas({ doc, selectedId, onSelect, onProps, onMove, onDuplicate, onDelete, width, recipient = SAMPLE_RECIPIENT, editable = true }: Props) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const liveRef = useRef<HTMLDivElement>(null);
  const ctx = useMemo(() => ({ recipient, unsubscribeUrl: "#", preferencesUrl: "#", siteUrl: "#", preview: true }), [recipient]);

  const announce = (msg: string) => { if (liveRef.current) liveRef.current.textContent = msg; };

  function onKey(e: React.KeyboardEvent, i: number, b: EmailBlock) {
    const inEditor = (e.target as HTMLElement).closest("input,textarea,[contenteditable='true'],.email-rt");
    if (e.altKey && e.key === "ArrowUp" && i > 0) { e.preventDefault(); onMove(i, i - 1); announce(`${BLOCK_LABELS[b.type]} moved up`); }
    else if (e.altKey && e.key === "ArrowDown" && i < doc.blocks.length - 1) { e.preventDefault(); onMove(i, i + 1); announce(`${BLOCK_LABELS[b.type]} moved down`); }
    else if (!inEditor && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); onDelete(b.id); announce(`${BLOCK_LABELS[b.type]} deleted`); }
    else if (!inEditor && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onSelect(b.id); }
  }

  const DropLine = ({ at }: { at: number }) => (
    <div
      onDragOver={(e) => { e.preventDefault(); setOverIndex(at); }}
      onDrop={(e) => { e.preventDefault(); if (dragIndex !== null) { onMove(dragIndex, at > dragIndex ? at - 1 : at); } setDragIndex(null); setOverIndex(null); }}
      className={`relative h-2 ${dragIndex !== null ? "" : "pointer-events-none"}`}
      aria-hidden="true"
    >
      {dragIndex !== null && overIndex === at && <div className="absolute inset-x-6 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-blue-600" />}
    </div>
  );

  return (
    <div className="mx-auto transition-[width] duration-200" style={{ width, maxWidth: "100%" }}>
      <div ref={liveRef} className="sr-only" aria-live="polite" />
      <div className="overflow-hidden rounded-lg border border-line shadow-sm" style={{ background: doc.settings.pageBackground, padding: "16px 8px" }} onClick={() => onSelect(null)}>
        <div style={{ background: doc.settings.contentBackground, maxWidth: doc.settings.width, margin: "0 auto", borderRadius: 8, paddingTop: 20, paddingBottom: 8 }} onClick={(e) => e.stopPropagation()}>
          <DropLine at={0} />
          {doc.blocks.map((b, i) => {
            const selected = b.id === selectedId;
            const richInline = editable && selected && (b.type === "richtext" || b.type === "announcement");
            const headingInline = editable && selected && b.type === "heading";
            return (
              <div key={b.id}>
                <div
                  tabIndex={0}
                  role="group"
                  aria-label={`${BLOCK_LABELS[b.type]} block ${i + 1} of ${doc.blocks.length}`}
                  aria-current={selected || undefined}
                  onClick={(e) => { e.stopPropagation(); onSelect(b.id); }}
                  onKeyDown={(e) => onKey(e, i, b)}
                  onDragOver={(e) => { if (dragIndex === null) return; e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setOverIndex(e.clientY < r.top + r.height / 2 ? i : i + 1); }}
                  onDrop={(e) => { e.preventDefault(); if (dragIndex !== null && overIndex !== null) onMove(dragIndex, overIndex > dragIndex ? overIndex - 1 : overIndex); setDragIndex(null); setOverIndex(null); }}
                  className={`group relative cursor-pointer outline-none transition-shadow ${selected ? "ring-2 ring-blue-600 ring-offset-0" : "hover:ring-1 hover:ring-blue-400/70 focus-visible:ring-2 focus-visible:ring-blue-500"} ${dragIndex === i ? "opacity-40" : ""}`}
                >
                  {dragIndex !== null && overIndex === i && <div className="absolute inset-x-4 -top-px z-10 h-[3px] rounded-full bg-blue-600" />}
                  {dragIndex !== null && overIndex === i + 1 && i === doc.blocks.length - 1 && <div className="absolute inset-x-4 -bottom-px z-10 h-[3px] rounded-full bg-blue-600" />}

                  {selected && editable && (
                    <div className="absolute -top-3.5 right-2 z-20 flex items-center gap-px overflow-hidden rounded-md border border-line-strong bg-paper-raised shadow" onClick={(e) => e.stopPropagation()}>
                      <span className="px-1.5 text-[10px] font-semibold uppercase text-mute">{BLOCK_LABELS[b.type]}</span>
                      <button type="button" draggable aria-label="Drag to reorder" title="Drag to reorder" onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", b.id); setDragIndex(i); }} onDragEnd={() => { setDragIndex(null); setOverIndex(null); }} className="grid h-6 w-6 cursor-grab place-items-center text-mute hover:bg-paper-sunk active:cursor-grabbing">⋮⋮</button>
                      <button type="button" aria-label="Move up" title="Move up (Alt+↑)" disabled={i === 0} onClick={() => { onMove(i, i - 1); announce("Moved up"); }} className="grid h-6 w-6 place-items-center text-mute hover:bg-paper-sunk disabled:opacity-30"><Icon name="arrowUp" size={13} /></button>
                      <button type="button" aria-label="Move down" title="Move down (Alt+↓)" disabled={i === doc.blocks.length - 1} onClick={() => { onMove(i, i + 1); announce("Moved down"); }} className="grid h-6 w-6 place-items-center text-mute hover:bg-paper-sunk disabled:opacity-30"><Icon name="arrowDown" size={13} /></button>
                      <button type="button" aria-label="Duplicate" title="Duplicate" onClick={() => onDuplicate(b.id)} className="grid h-6 w-6 place-items-center text-mute hover:bg-paper-sunk"><Icon name="copy" size={13} /></button>
                      <button type="button" aria-label="Delete" title="Delete" onClick={() => onDelete(b.id)} className="grid h-6 w-6 place-items-center text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"><Icon name="trash" size={13} /></button>
                    </div>
                  )}

                  {headingInline ? (
                    <div style={{ padding: `${b.style.spacing ?? 12}px 32px 0` }}>
                      <input
                        autoFocus aria-label="Heading text" value={b.props.text}
                        onChange={(e) => onProps(b.id, { text: e.target.value }, true)}
                        className="w-full border-0 bg-transparent p-0 outline-none"
                        style={{ fontSize: b.style.fontSize ?? (b.props.level === 1 ? 26 : b.props.level === 2 ? 21 : 17), fontWeight: b.style.fontWeight ?? 700, color: b.style.color || doc.settings.textColor, textAlign: b.style.align || "left", fontFamily: doc.settings.fontFamily, lineHeight: 1.25 }}
                      />
                    </div>
                  ) : richInline ? (
                    <div style={{ padding: `${b.style.spacing ?? 12}px 20px 4px` }} onClick={(e) => e.stopPropagation()}>
                      {b.type === "announcement" && <input aria-label="Highlight title" value={b.props.title} onChange={(e) => onProps(b.id, { title: e.target.value }, true)} placeholder="Title" className="mb-1 w-full rounded border border-line-strong bg-paper-raised px-2 py-1 text-[13px] font-semibold" />}
                      <RichField autoFocus label="Text" value={b.props.html} onChange={(html) => onProps(b.id, { html }, true)} />
                    </div>
                  ) : (
                    <div dangerouslySetInnerHTML={{ __html: renderBlockPreview(b, doc, ctx) }} />
                  )}
                </div>
                <DropLine at={i + 1} />
              </div>
            );
          })}
          {doc.blocks.length === 0 && <p className="px-8 py-10 text-center text-sm text-mute">This email is empty. Add a block from the panel.</p>}
        </div>
      </div>
    </div>
  );
}
