"use client";

import { useEffect, useRef, useState } from "react";
import { useEditor, useEditorState, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Icon from "@/components/ui/Icon";
import { sanitizeHtml, safeUrl } from "@/lib/broadcast/blocks";
import { VARIABLES, tokenFor } from "@/lib/broadcast/personalize";

type Props = {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  /** Compact variant for the canvas: toolbar floats above the text. */
  compact?: boolean;
  autoFocus?: boolean;
  label: string;
};

/** Variable picker: inserts a `{{token|fallback}}` so admins never have to remember the syntax. */
export function VariableMenu({ onPick, className = "" }: { onPick: (token: string) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);
  return (
    <div className={`relative ${className}`} ref={ref}>
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}
        className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-[12px] font-medium text-ink-800 hover:bg-paper">
        <span aria-hidden="true">{"{ }"}</span> Insert variable
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-1 w-60 rounded-lg border border-line-strong bg-paper-raised p-1 shadow-lg">
          {VARIABLES.map((v) => (
            <button key={v.key} role="menuitem" type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onPick(tokenFor(v.key)); setOpen(false); }}
              className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] hover:bg-[rgb(var(--hover))]">
              <span>{v.label}</span>
              <span className="truncate text-[11px] text-mute">{v.fallback ? `else “${v.fallback}”` : "e.g. " + v.sample}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const btn = "grid h-8 min-w-[32px] place-items-center rounded-md px-1.5 text-ink-800 transition-colors hover:bg-paper disabled:opacity-35";

export default function RichField({ value, onChange, placeholder, autoFocus, label }: Props) {
  const lastEmitted = useRef(value);
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, codeBlock: false, code: false, strike: false, horizontalRule: false, link: { openOnClick: false, autolink: false, HTMLAttributes: { rel: "noopener noreferrer nofollow" } } }),
      Placeholder.configure({ placeholder: placeholder ?? "Write something…" }),
    ],
    content: value || "<p></p>",
    editorProps: { attributes: { class: "email-rt focus:outline-none min-h-[44px] px-1 py-1", "aria-label": label } },
    onUpdate: ({ editor: e }) => {
      const html = sanitizeHtml(e.getHTML());
      lastEmitted.current = html;
      onChange(html);
    },
    autofocus: autoFocus ? "end" : false,
  });

  // External changes (undo/redo, template swap) are pushed into the editor without echoing back.
  useEffect(() => {
    if (editor && value !== lastEmitted.current) {
      lastEmitted.current = value;
      editor.commands.setContent(value || "<p></p>", { emitUpdate: false });
    }
  }, [value, editor]);

  const state = useEditorState({
    editor,
    selector: (ctx) => {
      const e = ctx.editor;
      return {
        bold: !!e?.isActive("bold"), italic: !!e?.isActive("italic"), underline: !!e?.isActive("underline"), link: !!e?.isActive("link"),
        h2: !!e?.isActive("heading", { level: 2 }), h3: !!e?.isActive("heading", { level: 3 }), ul: !!e?.isActive("bulletList"), ol: !!e?.isActive("orderedList"),
        undo: !!e?.can().undo(), redo: !!e?.can().redo(),
      };
    },
  });

  function setLink(e: Editor) {
    const prev = e.getAttributes("link").href as string | undefined;
    const url = window.prompt("Link address (https://…)", prev || "https://");
    if (url === null) return;
    if (url === "") return void e.chain().focus().extendMarkRange("link").unsetLink().run();
    const safe = safeUrl(url);
    if (!safe) return void window.alert("Only https, http, mailto and tel links are allowed.");
    e.chain().focus().extendMarkRange("link").setLink({ href: safe }).run();
  }

  const on = (a: boolean) => (a ? "bg-ink-800 !text-paper-raised hover:bg-ink-800" : "");
  return (
    <div className="overflow-hidden rounded-lg border border-line-strong bg-paper-raised focus-within:border-ink-600 focus-within:ring-1 focus-within:ring-ink-600">
      <div role="toolbar" aria-label="Text formatting" className="flex flex-wrap items-center gap-0.5 border-b border-line bg-paper-sunk/50 px-1 py-0.5">
        <button type="button" className={`${btn} ${on(!!state?.bold)}`} aria-label="Bold" aria-pressed={!!state?.bold} title="Bold (Ctrl+B)" onMouseDown={(e) => e.preventDefault()} onClick={() => editor?.chain().focus().toggleBold().run()}><span className="font-bold">B</span></button>
        <button type="button" className={`${btn} ${on(!!state?.italic)}`} aria-label="Italic" aria-pressed={!!state?.italic} title="Italic (Ctrl+I)" onMouseDown={(e) => e.preventDefault()} onClick={() => editor?.chain().focus().toggleItalic().run()}><span className="italic">I</span></button>
        <button type="button" className={`${btn} ${on(!!state?.underline)}`} aria-label="Underline" aria-pressed={!!state?.underline} title="Underline (Ctrl+U)" onMouseDown={(e) => e.preventDefault()} onClick={() => editor?.chain().focus().toggleUnderline().run()}><span className="underline">U</span></button>
        <button type="button" className={`${btn} ${on(!!state?.link)}`} aria-label="Link" aria-pressed={!!state?.link} title="Link" onMouseDown={(e) => e.preventDefault()} onClick={() => editor && setLink(editor)}><span className="text-[12px] font-semibold">Link</span></button>
        <span className="mx-0.5 h-5 w-px bg-line-strong" aria-hidden="true" />
        <button type="button" className={`${btn} ${on(!!state?.h2)}`} aria-label="Heading" aria-pressed={!!state?.h2} title="Heading" onMouseDown={(e) => e.preventDefault()} onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}><span className="text-[12px] font-bold">H2</span></button>
        <button type="button" className={`${btn} ${on(!!state?.h3)}`} aria-label="Subheading" aria-pressed={!!state?.h3} title="Subheading" onMouseDown={(e) => e.preventDefault()} onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}><span className="text-[11px] font-bold">H3</span></button>
        <button type="button" className={`${btn} ${on(!!state?.ul)}`} aria-label="Bulleted list" aria-pressed={!!state?.ul} title="Bulleted list" onMouseDown={(e) => e.preventDefault()} onClick={() => editor?.chain().focus().toggleBulletList().run()}>•</button>
        <button type="button" className={`${btn} ${on(!!state?.ol)}`} aria-label="Numbered list" aria-pressed={!!state?.ol} title="Numbered list" onMouseDown={(e) => e.preventDefault()} onClick={() => editor?.chain().focus().toggleOrderedList().run()}><span className="text-[12px] font-semibold">1.</span></button>
        <span className="mx-0.5 h-5 w-px bg-line-strong" aria-hidden="true" />
        <button type="button" className={btn} aria-label="Clear formatting" title="Clear formatting" onMouseDown={(e) => e.preventDefault()} onClick={() => editor?.chain().focus().clearNodes().unsetAllMarks().run()}><Icon name="close" size={14} /></button>
        <button type="button" className={btn} aria-label="Undo" title="Undo" disabled={!state?.undo} onMouseDown={(e) => e.preventDefault()} onClick={() => editor?.chain().focus().undo().run()}><Icon name="arrowLeft" size={14} /></button>
        <button type="button" className={btn} aria-label="Redo" title="Redo" disabled={!state?.redo} onMouseDown={(e) => e.preventDefault()} onClick={() => editor?.chain().focus().redo().run()}><Icon name="arrowRight" size={14} /></button>
        <VariableMenu className="ml-auto" onPick={(t) => editor?.chain().focus().insertContent(t).run()} />
      </div>
      <EditorContent editor={editor} className="px-2 py-1.5 text-[14px]" />
    </div>
  );
}
