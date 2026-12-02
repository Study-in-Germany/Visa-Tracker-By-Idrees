import { createBlock, escapeHtml, sanitizeHtml, safeUrl, type EmailBlock } from "./blocks";

function inline(src: string): string {
  let s = escapeHtml(src);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, t: string, u: string) => {
    const url = safeUrl(u.replace(/&amp;/g, "&"));
    return url ? `<a href="${escapeHtml(url)}">${t}</a>` : t;
  });
  s = s.replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (_m, a, b) => `<strong>${a ?? b}</strong>`);
  s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*(?!\*)|(^|[^_])_([^_\s][^_]*)_(?!_)/g, (_m, p1, a, p2, b) => `${p1 ?? p2 ?? ""}<em>${a ?? b}</em>`);
  return s;
}

/** Converts Markdown into editable blocks. Supported: headings, paragraphs, lists, links, bold/italic, images, quotes, rules. Raw HTML is escaped, never passed through. */
export function markdownToBlocks(md: string): EmailBlock[] {
  const lines = md.replace(/\r/g, "").slice(0, 100_000).split("\n");
  const blocks: EmailBlock[] = [];
  let para: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flushPara = () => {
    if (para.length) blocks.push(createBlock("richtext", { props: { html: sanitizeHtml(`<p>${para.map(inline).join("<br>")}</p>`) } }));
    para = [];
  };
  const flushList = () => {
    if (list) blocks.push(createBlock("list", { props: { ordered: list.ordered, items: list.items.map((i) => i.replace(/\*\*|__|\[([^\]]+)\]\([^)]*\)/g, "$1")) } }));
    list = null;
  };
  for (const line of lines) {
    let m: RegExpExecArray | null;
    if (!line.trim()) { flushPara(); flushList(); continue; }
    if ((m = /^(#{1,3})\s+(.*)$/.exec(line))) {
      flushPara(); flushList();
      blocks.push(createBlock("heading", { props: { text: m[2].replace(/[*_`]/g, "").trim(), level: m[1].length } }));
    } else if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
      flushPara(); flushList(); blocks.push(createBlock("divider"));
    } else if ((m = /^!\[([^\]]*)\]\(([^)\s]+)\)\s*$/.exec(line))) {
      flushPara(); flushList();
      blocks.push(createBlock("image", { props: { src: safeUrl(m[2]), alt: m[1] } }));
    } else if ((m = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(line))) {
      flushPara();
      const ordered = /\d/.test(m[1]);
      if (list && list.ordered !== ordered) flushList();
      list = list ?? { ordered, items: [] };
      list.items.push(m[2]);
    } else if ((m = /^>\s?(.*)$/.exec(line))) {
      flushPara(); flushList();
      blocks.push(createBlock("announcement", { props: { title: "", html: sanitizeHtml(`<p>${inline(m[1])}</p>`) } }));
    } else {
      flushList(); para.push(line.trim());
    }
  }
  flushPara(); flushList();
  return blocks.slice(0, 100);
}

/** Plain text → one paragraph block per blank-line separated paragraph. */
export function textToBlocks(text: string): EmailBlock[] {
  return text
    .replace(/\r/g, "")
    .slice(0, 100_000)
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 100)
    .map((p) => createBlock("richtext", { props: { html: `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>` } }));
}
