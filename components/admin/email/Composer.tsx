"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";
import { ErrorState, Notice, Skeleton } from "@/components/ui/States";
import { invalidateApi, useApi } from "@/hooks/useApi";
import { apiFetch, jsonInit } from "@/lib/api";
import { createBlock, sanitizeDoc, newBlockId, type BlockStyle, type BlockType, type EmailDoc, type EmailDocSettings } from "@/lib/broadcast/blocks";
import { markdownToBlocks, textToBlocks } from "@/lib/broadcast/markdown";
import { personalize, SAMPLE_RECIPIENT, type RecipientVars } from "@/lib/broadcast/personalize";
import { renderEmailHtml } from "@/lib/broadcast/render";
import type { AudienceDef } from "@/lib/broadcast/audience-types";
import AudiencePicker from "./AudiencePicker";
import Canvas, { BlockPalette } from "./Canvas";
import Inspector from "./Inspector";
import ReviewPanel from "./ReviewPanel";
import { TemplateThumb, useDebouncedEffect, useDocHistory, StatusPill } from "./shared";
import { VariableMenu } from "./RichField";

type Campaign = { id: string; name: string; subject: string; previewText: string | null; senderIdentityId: string | null; replyTo: string | null; content: unknown; audience: any; status: string; trackClicks: boolean; locked: boolean };
type Template = { id: string; name: string; category: string; description?: string | null; thumb: string[]; system: boolean };
type Sender = { id: string; label: string; fromName: string; fromEmail: string; verifiedAt: string | null; active: boolean };
type Step = "audience" | "compose" | "preview" | "review";
const STEPS: [Step, string][] = [["audience", "Audience"], ["compose", "Compose"], ["preview", "Preview"], ["review", "Review"]];

function useMedia(query: string, initial = false) {
  const [m, setM] = useState(initial);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setM(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return m;
}

const inputCls = "w-full rounded-lg border border-line-strong bg-paper-raised px-2.5 py-1.5 text-[13px] focus:border-ink-600 focus:outline-none focus:ring-1 focus:ring-ink-600";

export default function Composer({ campaignId, initialTemplate }: { campaignId: string; initialTemplate?: string | null }) {
  const router = useRouter();
  const { data, error, loading } = useApi<{ campaign: Campaign }>(`/api/admin/email/campaigns/${campaignId}`);
  const settings = useApi<{ limits: { timezone: string } }>("/api/admin/email/settings");
  const senders = useApi<{ items: Sender[] }>("/api/admin/email/senders");
  const tpls = useApi<{ categories: string[]; templates: Template[] }>("/api/admin/email/templates");

  const history = useDocHistory(null);
  const { doc } = history;
  const [meta, setMeta] = useState({ name: "", subject: "", previewText: "", senderIdentityId: "" as string, replyTo: "", trackClicks: false });
  const [audience, setAudience] = useState<AudienceDef>({ consent: {} });
  const [step, setStep] = useState<Step>("compose");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [save, setSave] = useState<"saved" | "saving" | "dirty" | "error">("saved");
  const [saveError, setSaveError] = useState("");
  const [sheet, setSheet] = useState<null | "blocks" | "edit" | "templates">(null);
  const [showTemplates, setShowTemplates] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [saveTpl, setSaveTpl] = useState(false);
  const [tplName, setTplName] = useState("");
  const [tplCat, setTplCat] = useState("Newsletters");
  const [testMsg, setTestMsg] = useState<string>("");
  const [tplQuery, setTplQuery] = useState("");
  const [tplCategory, setTplCategory] = useState("");
  const [loadedTemplate, setLoadedTemplate] = useState<{ id: string; name: string } | null>(null);

  const initialised = useRef(false);
  const dirty = useRef(false);
  const saving = useRef<Promise<void> | null>(null);
  const isLg = useMedia("(min-width: 1024px)");
  const isMd = useMedia("(min-width: 768px)");

  // One-time initialisation from the server.
  useEffect(() => {
    if (!data || initialised.current) return;
    const c = data.campaign;
    if (c.locked) { router.replace(`/admin/email/campaigns/${c.id}`); return; }
    initialised.current = true;
    history.reset(sanitizeDoc(c.content));
    setMeta({ name: c.name, subject: c.subject, previewText: c.previewText ?? "", senderIdentityId: c.senderIdentityId ?? "", replyTo: c.replyTo ?? "", trackClicks: c.trackClicks });
    setAudience({ consent: {}, ...(c.audience || {}) });
    if (initialTemplate) void applyTemplate(initialTemplate, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  // Default sender once identities load.
  useEffect(() => {
    if (!meta.senderIdentityId && senders.data?.items.length && initialised.current) {
      const d = senders.data.items.find((s) => s.active) ?? null;
      if (d) setMeta((m) => ({ ...m, senderIdentityId: d.id }));
    }
  }, [senders.data, meta.senderIdentityId, doc]);

  const touch = useCallback(() => { dirty.current = true; setSave("dirty"); }, []);

  const doSave = useCallback(async (): Promise<boolean> => {
    if (!initialised.current || !dirty.current) return true;
    if (saving.current) await saving.current;
    dirty.current = false;
    setSave("saving");
    const body = { name: meta.name, subject: meta.subject, previewText: meta.previewText || null, senderIdentityId: meta.senderIdentityId || null, replyTo: meta.replyTo || null, trackClicks: meta.trackClicks, content: doc, audience };
    let ok = true;
    const p = apiFetch(`/api/admin/email/campaigns/${campaignId}`, jsonInit("PATCH", body))
      .then(() => { setSave(dirty.current ? "dirty" : "saved"); setSaveError(""); })
      .catch((e) => { ok = false; dirty.current = true; setSave("error"); setSaveError(e?.message || "Could not save."); })
      .finally(() => { saving.current = null; });
    saving.current = p;
    await p;
    return ok;
  }, [meta, doc, audience, campaignId]);

  useDebouncedEffect(() => { void doSave(); }, [meta, doc, audience], 1500);

  // Leaving the page with unsaved edits.
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty.current) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, []);

  const flush = useCallback(async () => { dirty.current = true; if (!(await doSave())) throw new Error("Your changes could not be saved. Check your connection and try again."); }, [doSave]);

  // ───────── document operations ─────────
  const setDoc = history.set;
  const edit = (fn: (d: EmailDoc) => EmailDoc, coalesce = false) => { setDoc(fn, { coalesce }); touch(); };
  const updateProps = (id: string, patch: Record<string, any>, coalesce = false) => edit((d) => ({ ...d, blocks: d.blocks.map((b) => (b.id === id ? { ...b, props: { ...b.props, ...patch } } : b)) }), coalesce);
  const updateStyle = (id: string, patch: Partial<BlockStyle>) => edit((d) => ({ ...d, blocks: d.blocks.map((b) => (b.id === id ? { ...b, style: { ...b.style, ...patch } } : b)) }), true);
  const updateSettings = (patch: Partial<EmailDocSettings>) => edit((d) => ({ ...d, settings: { ...d.settings, ...patch } }), true);
  const move = (from: number, to: number) => edit((d) => { const arr = [...d.blocks]; const [b] = arr.splice(from, 1); arr.splice(to, 0, b); return { ...d, blocks: arr }; });
  const duplicate = (id: string) => edit((d) => { const i = d.blocks.findIndex((b) => b.id === id); if (i < 0) return d; const copy = { ...JSON.parse(JSON.stringify(d.blocks[i])), id: newBlockId() }; const arr = [...d.blocks]; arr.splice(i + 1, 0, copy); setSelectedId(copy.id); return { ...d, blocks: arr }; });
  const remove = (id: string) => { edit((d) => ({ ...d, blocks: d.blocks.filter((b) => b.id !== id) })); setSelectedId(null); };
  function addBlock(t: BlockType) {
    const b = createBlock(t);
    edit((d) => {
      const arr = [...d.blocks];
      const sel = arr.findIndex((x) => x.id === selectedId);
      // Insert after the selected block, otherwise before the footer.
      const at = sel >= 0 ? sel + 1 : Math.max(0, arr.findIndex((x) => x.type === "footer") === -1 ? arr.length : arr.findIndex((x) => x.type === "footer"));
      arr.splice(at, 0, b);
      return { ...d, blocks: arr };
    });
    setSelectedId(b.id);
    if (!isLg) setSheet("edit");
  }

  async function applyTemplate(id: string, silent = false) {
    if (!silent && doc && doc.blocks.filter((b) => b.type !== "footer").length > 1 && !window.confirm("Replace the current email with this template? You can undo this.")) return;
    try {
      const t = await apiFetch<{ id: string; name: string; subject: string; previewText: string; content: unknown; system: boolean }>(`/api/admin/email/templates/${encodeURIComponent(id)}`);
      history.set(sanitizeDoc(t.content));
      setMeta((m) => ({ ...m, subject: m.subject || t.subject, previewText: m.previewText || t.previewText, name: m.name && m.name !== "Untitled campaign" ? m.name : t.name }));
      setLoadedTemplate(t.system ? null : { id: t.id, name: t.name });
      setSelectedId(null);
      touch();
      setSheet(null);
      setShowTemplates(false);
    } catch (e: any) {
      window.alert(e?.message || "Could not load the template.");
    }
  }

  function importContent() {
    const blocks = /^\s*(#|[-*]\s|\d+\.\s|>|!\[)/m.test(importText) ? markdownToBlocks(importText) : textToBlocks(importText);
    if (!blocks.length) return;
    edit((d) => {
      const arr = [...d.blocks];
      const f = arr.findIndex((b) => b.type === "footer");
      arr.splice(f === -1 ? arr.length : f, 0, ...blocks);
      return { ...d, blocks: arr };
    });
    setImportOpen(false);
    setImportText("");
  }

  async function saveAsTemplate(mode: "new" | "update") {
    if (!doc) return;
    try {
      if (mode === "update" && loadedTemplate) await apiFetch(`/api/admin/email/templates/${loadedTemplate.id}`, jsonInit("PATCH", { content: doc, name: tplName || loadedTemplate.name }));
      else await apiFetch("/api/admin/email/templates", jsonInit("POST", { name: tplName.trim() || meta.name || "My template", category: tplCat, content: doc }));
      invalidateApi("/api/admin/email/templates");
      setSaveTpl(false);
      setTestMsg("Template saved.");
      setTimeout(() => setTestMsg(""), 3000);
    } catch (e: any) {
      window.alert(e?.message || "Could not save the template.");
    }
  }

  async function sendTest() {
    try {
      await flush();
      await apiFetch(`/api/admin/email/campaigns/${campaignId}/action`, jsonInit("POST", { action: "test" }));
      setTestMsg("Test email sent to your address.");
    } catch (e: any) {
      setTestMsg(e?.message || "Could not send the test.");
    }
    setTimeout(() => setTestMsg(""), 5000);
  }

  // Keyboard shortcuts: undo / redo.
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input,textarea,.email-rt")) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? history.redo() : history.undo(); touch(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); history.redo(); touch(); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [history, touch]);

  const selected = doc?.blocks.find((b) => b.id === selectedId) ?? null;
  const filteredTpls = useMemo(() => (tpls.data?.templates ?? []).filter((t) => (!tplCategory || t.category === tplCategory) && (!tplQuery || `${t.name} ${t.category}`.toLowerCase().includes(tplQuery.toLowerCase()))), [tpls.data, tplQuery, tplCategory]);

  if (error) return <ErrorState error={error} />;
  if (loading && !data || !doc) return <div className="space-y-3 p-4"><Skeleton className="h-12 w-full" /><Skeleton className="h-[60vh] w-full" /></div>;

  const senderList = senders.data?.items.filter((s) => s.active) ?? [];
  const sender = senderList.find((s) => s.id === meta.senderIdentityId) ?? null;
  const canvasWidth = device === "mobile" ? 390 : 680;

  // ───────── panels ─────────
  const templatePanel = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-1.5 pb-2">
        <p className="text-[13px] font-semibold">Templates</p>
        <input value={tplQuery} onChange={(e) => setTplQuery(e.target.value)} placeholder="Search templates" aria-label="Search templates" className={inputCls} />
        <select value={tplCategory} onChange={(e) => setTplCategory(e.target.value)} aria-label="Category" className={inputCls}><option value="">All categories</option>{tpls.data?.categories.map((c) => <option key={c}>{c}</option>)}</select>
      </div>
      <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
        {!tpls.data && <li><Skeleton className="h-24 w-full" /></li>}
        {filteredTpls.map((t) => (
          <li key={t.id} className="group relative">
            <button type="button" onClick={() => void applyTemplate(t.id)} className="block w-full rounded-lg border border-line bg-paper-raised p-1.5 text-left transition-colors hover:border-ink-600">
              <TemplateThumb rows={t.thumb} />
              <span className="mt-1 block truncate px-0.5 text-[12px] font-semibold">{t.name}</span>
              <span className="block truncate px-0.5 text-[11px] text-mute">{t.category}</span>
            </button>
          </li>
        ))}
        {tpls.data && !filteredTpls.length && <li className="py-4 text-center text-xs text-mute">No templates match.</li>}
      </ul>
    </div>
  );

  const rightPanel = (
    <div className="space-y-5">
      {selected ? (
        <>
          <button type="button" onClick={() => setSelectedId(null)} className="inline-flex items-center gap-1 text-xs text-mute hover:text-ink-900"><Icon name="arrowLeft" size={12} /> All blocks</button>
          <Inspector block={selected} doc={doc} onStyle={(p) => updateStyle(selected.id, p)} onProps={(p) => updateProps(selected.id, p, true)} onSettings={updateSettings} inlineEditors={!isLg} />
        </>
      ) : (
        <>
          <BlockPalette onAdd={addBlock} onImport={() => setImportOpen(true)} />
          <hr className="border-line" />
          <Inspector block={null} doc={doc} onStyle={() => undefined} onProps={() => undefined} onSettings={updateSettings} inlineEditors={false} />
        </>
      )}
    </div>
  );

  const toolbarBtn = "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-2 text-[12px] font-medium text-ink-800 hover:bg-[rgb(var(--hover))] disabled:opacity-35";
  const recipient: RecipientVars = SAMPLE_RECIPIENT;

  return (
    <div className="flex min-h-[calc(100dvh-var(--header-h,56px))] flex-col bg-paper">
      {/* Top toolbar */}
      <div className="sticky top-0 z-30 border-b border-line bg-[rgb(var(--chrome)/0.97)] backdrop-blur">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <input value={meta.name} onChange={(e) => { setMeta((m) => ({ ...m, name: e.target.value })); touch(); }} aria-label="Campaign name" maxLength={120} className="min-w-0 max-w-[260px] flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-1 text-[15px] font-semibold hover:border-line-strong focus:border-ink-600 focus:bg-paper-raised focus:outline-none" />
            <StatusPill status="DRAFT" />
            <span className="hidden text-[11px] text-mute sm:inline" aria-live="polite">{save === "saving" ? "Saving…" : save === "dirty" ? "Unsaved changes" : save === "error" ? <span className="text-red-700">Not saved: {saveError}</span> : "Saved"}</span>
          </div>
          <div className="flex items-center gap-0.5">
            <button type="button" className={toolbarBtn} onClick={() => { history.undo(); touch(); }} disabled={!history.canUndo} aria-label="Undo" title="Undo (Ctrl+Z)"><Icon name="arrowLeft" size={15} /></button>
            <button type="button" className={toolbarBtn} onClick={() => { history.redo(); touch(); }} disabled={!history.canRedo} aria-label="Redo" title="Redo (Ctrl+Y)"><Icon name="arrowRight" size={15} /></button>
            <span className="mx-1 hidden h-5 w-px bg-line-strong sm:block" />
            <button type="button" className={`${toolbarBtn} ${device === "desktop" ? "bg-paper-sunk" : ""}`} aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")} title="Desktop preview">Desktop</button>
            <button type="button" className={`${toolbarBtn} ${device === "mobile" ? "bg-paper-sunk" : ""}`} aria-pressed={device === "mobile"} onClick={() => setDevice("mobile")} title="Mobile preview">Mobile</button>
            <span className="mx-1 hidden h-5 w-px bg-line-strong sm:block" />
            <button type="button" className={`${toolbarBtn} hidden md:inline-flex`} onClick={sendTest}>Test email</button>
            <button type="button" className={`${toolbarBtn} hidden md:inline-flex`} onClick={() => { setTplName(loadedTemplate?.name || meta.name); setSaveTpl(true); }}>Save template</button>
            <Button size="sm" onClick={() => void flush().then(() => setStep("review")).catch(() => undefined)}>Review &amp; send</Button>
          </div>
        </div>
        {testMsg && <p className="px-3 pb-1.5 text-[12px] text-ink-700" role="status">{testMsg}</p>}
        <nav aria-label="Steps" className="flex gap-1 overflow-x-auto px-3 pb-2">
          {STEPS.map(([k, l], i) => (
            <button key={k} type="button" onClick={() => { if (k === "review") void flush().then(() => setStep(k)).catch(() => undefined); else setStep(k); }} aria-current={step === k ? "step" : undefined} className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] font-medium ${step === k ? "bg-ink-900 text-paper-raised dark:bg-white dark:text-black" : "text-ink-700 hover:bg-[rgb(var(--hover))]"}`}>
              <span className={`grid h-4 w-4 place-items-center rounded-full text-[10px] ${step === k ? "bg-white/20" : "bg-paper-sunk"}`}>{i + 1}</span>{l}
            </button>
          ))}
        </nav>
      </div>

      {step === "audience" && <div className="mx-auto w-full max-w-6xl p-3 sm:p-4"><AudiencePicker audience={audience} onChange={(a) => { setAudience(a); touch(); }} /></div>}

      {step === "compose" && (
        <div className="flex min-h-0 flex-1">
          {isMd && (isLg || showTemplates) && <aside aria-label="Template library" className={`w-[210px] shrink-0 border-r border-line p-3 ${isLg ? "" : "absolute z-20 h-[70vh] bg-paper shadow-xl"}`}>{templatePanel}</aside>}
          <main className="min-w-0 flex-1 overflow-y-auto bg-paper-sunk/60 pb-24 lg:pb-6" onClick={() => setSelectedId(null)}>
            <div className="mx-auto max-w-[720px] space-y-2 px-3 pt-3" onClick={(e) => e.stopPropagation()}>
              <div className="grid gap-2 rounded-xl border border-line bg-paper-raised p-2.5 sm:grid-cols-2">
                <label className="block sm:col-span-2"><span className="text-[11px] text-mute">Subject</span>
                  <div className="flex gap-1"><input value={meta.subject} onChange={(e) => { setMeta((m) => ({ ...m, subject: e.target.value })); touch(); }} maxLength={200} placeholder="Your Germany journey starts here" className={inputCls} /><VariableMenu onPick={(t) => { setMeta((m) => ({ ...m, subject: m.subject + t })); touch(); }} /></div></label>
                <label className="block"><span className="text-[11px] text-mute">Preview text</span><input value={meta.previewText} onChange={(e) => { setMeta((m) => ({ ...m, previewText: e.target.value })); touch(); }} maxLength={200} placeholder="Shown next to the subject in the inbox" className={inputCls} /></label>
                <label className="block"><span className="text-[11px] text-mute">Sender</span>
                  <select value={meta.senderIdentityId} onChange={(e) => { setMeta((m) => ({ ...m, senderIdentityId: e.target.value })); touch(); }} className={inputCls}>
                    {!senderList.length && <option value="">No sender set up (Email Settings)</option>}
                    {senderList.map((s) => <option key={s.id} value={s.id}>{s.fromName} &lt;{s.fromEmail}&gt;{s.verifiedAt ? "" : " (unverified)"}</option>)}
                  </select></label>
                <label className="block sm:col-span-2"><span className="text-[11px] text-mute">Reply-to (optional, defaults to the sender)</span><input value={meta.replyTo} onChange={(e) => { setMeta((m) => ({ ...m, replyTo: e.target.value })); touch(); }} type="email" maxLength={254} className={inputCls} /></label>
              </div>
              {!isLg && isMd && <button type="button" onClick={() => setShowTemplates((s) => !s)} className="text-xs font-medium underline">{showTemplates ? "Hide templates" : "Show templates"}</button>}
            </div>
            <div className="mt-3 px-2">
              <Canvas doc={doc} selectedId={selectedId} onSelect={(id) => { setSelectedId(id); if (id && !isLg && !isMd) setSheet("edit"); }} onProps={updateProps} onMove={move} onDuplicate={duplicate} onDelete={remove} width={canvasWidth} recipient={recipient} editable={isLg || isMd} />
            </div>
          </main>
          {isLg && <aside aria-label="Block settings" className="w-[300px] shrink-0 overflow-y-auto border-l border-line p-3.5">{rightPanel}</aside>}
        </div>
      )}

      {step === "compose" && !isLg && (
        <>
          <div className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-[rgb(var(--chrome)/0.97)] pb-[env(safe-area-inset-bottom)] backdrop-blur">
            {([["templates", "Templates"], ["blocks", "Add"], ["edit", selected ? "Edit block" : "Appearance"]] as const).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setSheet(k)} className="flex min-h-[52px] flex-1 flex-col items-center justify-center text-[12px] font-medium text-ink-800">{l}</button>
            ))}
          </div>
          <Modal open={sheet === "templates"} onClose={() => setSheet(null)} title="Templates">{<div className="max-h-[60vh] overflow-y-auto">{templatePanel}</div>}</Modal>
          <Modal open={sheet === "blocks"} onClose={() => setSheet(null)} title="Add a block"><BlockPalette onAdd={(t) => { addBlock(t); setSheet("edit"); }} onImport={() => { setSheet(null); setImportOpen(true); }} /></Modal>
          <Modal open={sheet === "edit"} onClose={() => setSheet(null)} title={selected ? "Edit block" : "Appearance"}>
            <div className="max-h-[65vh] overflow-y-auto">
              <Inspector block={selected} doc={doc} onStyle={(p) => selected && updateStyle(selected.id, p)} onProps={(p) => selected && updateProps(selected.id, p, true)} onSettings={updateSettings} inlineEditors />
              {selected && <div className="mt-3 flex gap-2"><Button size="sm" variant="secondary" onClick={() => duplicate(selected.id)}>Duplicate</Button><Button size="sm" variant="danger" onClick={() => { remove(selected.id); setSheet(null); }}>Delete</Button></div>}
            </div>
          </Modal>
        </>
      )}

      {step === "preview" && (
        <PreviewStep doc={doc} subject={meta.subject} previewText={meta.previewText} sender={sender ? `${sender.fromName}` : "Your sender"} device={device} setDevice={setDevice} />
      )}

      {step === "review" && (
        <div className="p-3 sm:p-4">
          <ReviewPanel campaignId={campaignId} subject={meta.subject} previewText={meta.previewText} timezone={settings.data?.limits.timezone || "UTC"} flush={flush} onBackToStep={(s) => setStep(s)} onSent={() => { invalidateApi("/api/admin/email"); dirty.current = false; router.push(`/admin/email/campaigns/${campaignId}`); }} />
        </div>
      )}

      <Modal open={importOpen} onClose={() => setImportOpen(false)} title="Paste Markdown or text">
        <div className="space-y-2">
          <textarea value={importText} onChange={(e) => setImportText(e.target.value)} rows={9} placeholder={"# Heading\n\nA paragraph with **bold** and a [link](https://example.com).\n\n- A list item"} className={inputCls} aria-label="Markdown or plain text" />
          <p className="text-xs text-mute">Headings, paragraphs, lists, links, images and quotes become editable blocks. Anything unsafe is removed.</p>
          <Button disabled={!importText.trim()} onClick={importContent}>Add to email</Button>
        </div>
      </Modal>

      <Modal open={saveTpl} onClose={() => setSaveTpl(false)} title="Save as template">
        <div className="space-y-2.5">
          <label className="block text-[13px] font-medium">Name<input value={tplName} onChange={(e) => setTplName(e.target.value)} maxLength={80} className={`${inputCls} mt-1`} /></label>
          <label className="block text-[13px] font-medium">Category<select value={tplCat} onChange={(e) => setTplCat(e.target.value)} className={`${inputCls} mt-1`}>{tpls.data?.categories.map((c) => <option key={c}>{c}</option>)}</select></label>
          <div className="flex gap-2">
            <Button onClick={() => void saveAsTemplate("new")}>Save as new</Button>
            {loadedTemplate && <Button variant="secondary" onClick={() => void saveAsTemplate("update")}>Update “{loadedTemplate.name}”</Button>}
          </div>
          <Notice tone="info">Templates store structured content, not HTML, and keep a version history.</Notice>
        </div>
      </Modal>
    </div>
  );
}

function PreviewStep({ doc, subject, previewText, sender, device, setDevice }: { doc: EmailDoc; subject: string; previewText: string; sender: string; device: "desktop" | "mobile"; setDevice: (d: "desktop" | "mobile") => void }) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<RecipientVars | null>(null);
  const { data } = useApi<{ items: { name: string; email: string; university: string | null; intake: string | null; embassy: string; visaStatus: string }[] }>(q.trim().length >= 2 ? `/api/admin/email/audience/students?q=${encodeURIComponent(q.trim())}&size=10` : null);
  const r = picked ?? SAMPLE_RECIPIENT;
  const html = useMemo(() => renderEmailHtml(doc, { recipient: r, previewText, unsubscribeUrl: "#", preferencesUrl: "#", siteUrl: "#", preview: true }), [doc, r, previewText]);
  const subj = personalize(subject || "(no subject)", r, false);
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-4 p-3 sm:p-4 lg:grid-cols-[300px_1fr]">
      <div className="space-y-3">
        <section className="rounded-xl border border-line bg-paper-raised p-3">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-mute">Inbox preview</p>
          <div className="rounded-lg border border-line p-2.5">
            <div className="flex items-center gap-2.5"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-700 text-[13px] font-semibold text-white">{sender.slice(0, 1).toUpperCase()}</span>
              <div className="min-w-0"><p className="truncate text-[13px] font-semibold">{sender}</p><p className="truncate text-[13px]">{subj}</p><p className="truncate text-[12px] text-mute">{personalize(previewText || "", r, false) || "No preview text. Inboxes will show the first lines of the email."}</p></div></div>
          </div>
        </section>
        <section className="rounded-xl border border-line bg-paper-raised p-3">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-mute">Preview as recipient</p>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a tracked student" aria-label="Search a student to preview" className={inputCls} />
          <ul className="mt-1.5 max-h-40 overflow-auto">
            {data?.items.map((s) => <li key={s.email}><button type="button" onClick={() => setPicked({ email: s.email, name: s.name, university: s.university, intake: s.intake, embassy: s.embassy, applicationStatus: s.visaStatus })} className="w-full rounded px-2 py-1.5 text-left text-[13px] hover:bg-[rgb(var(--hover))]">{s.name}<span className="block text-[11px] text-mute">{s.university || "No university"}</span></button></li>)}
          </ul>
          <p className="mt-2 text-[12px] text-mute">Showing: <strong>{picked?.name || "Sample (Ahmed Khan)"}</strong>{picked && <button type="button" className="ml-2 underline" onClick={() => setPicked(null)}>use sample</button>}</p>
          <p className="mt-1 text-[11px] text-mute">Only you see this preview. Recipients never see each other's data.</p>
        </section>
        <p className="text-[11px] leading-snug text-mute">This is an approximation. Gmail, Outlook and Apple Mail each render email differently, and dark mode may recolour it. Send a test email to check your own inbox.</p>
      </div>
      <div className="min-w-0">
        <div className="mb-2 flex gap-1">{(["desktop", "mobile"] as const).map((d) => <button key={d} type="button" aria-pressed={device === d} onClick={() => setDevice(d)} className={`rounded-lg px-3 py-1 text-[12px] font-medium ${device === d ? "bg-ink-900 text-paper-raised dark:bg-white dark:text-black" : "border border-line-strong"}`}>{d === "desktop" ? "Desktop" : "Mobile"}</button>)}</div>
        <div className="overflow-hidden rounded-xl border border-line bg-white shadow-sm" style={{ width: device === "mobile" ? 390 : "100%", maxWidth: "100%" }}>
          <iframe title="Email preview" sandbox="" srcDoc={html} className="block h-[75vh] w-full border-0 bg-white" />
        </div>
      </div>
    </div>
  );
}

