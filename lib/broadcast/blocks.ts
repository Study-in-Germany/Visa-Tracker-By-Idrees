/**
 * Structured, versioned email document model. Pure (no Node/DOM imports) so the same code runs in the
 * editor preview, the server renderer and tests. Emails are *generated* from this document; raw HTML is never stored as source.
 */
export const DOC_VERSION = 1;

export const BLOCK_TYPES = [
  "heading", "richtext", "image", "imageCaption", "columns", "button", "link", "resourceCard",
  "download", "divider", "spacer", "list", "announcement", "signature", "social", "logo", "footer",
] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];

export type Align = "left" | "center" | "right";
export type BlockStyle = {
  fontSize?: number;
  fontWeight?: 400 | 500 | 600 | 700;
  color?: string;
  background?: string;
  align?: Align;
  /** Padding in px. */
  padding?: number;
  /** Space above the block in px. */
  spacing?: number;
  /** Block width as a percentage of the content column (images, buttons). */
  width?: number;
};

export type SocialLink = { network: string; url: string };
export type Column = { heading?: string; html: string; image?: string; imageAlt?: string };

export type EmailBlock = {
  id: string;
  type: BlockType;
  style: BlockStyle;
  props: Record<string, any>;
};

export type EmailDocSettings = {
  width: number;
  pageBackground: string;
  contentBackground: string;
  textColor: string;
  linkColor: string;
  fontFamily: string;
};

export type EmailDoc = { version: number; settings: EmailDocSettings; blocks: EmailBlock[] };

export const DEFAULT_SETTINGS: EmailDocSettings = {
  width: 600,
  pageBackground: "#f4f4f1",
  contentBackground: "#ffffff",
  textColor: "#1f2a24",
  linkColor: "#17402f",
  fontFamily: "Arial, Helvetica, sans-serif",
};

export const FONT_STACKS = [
  { value: "Arial, Helvetica, sans-serif", label: "Arial" },
  { value: "Georgia, 'Times New Roman', serif", label: "Georgia" },
  { value: "Verdana, Geneva, sans-serif", label: "Verdana" },
  { value: "'Trebuchet MS', Helvetica, sans-serif", label: "Trebuchet" },
];

let counter = 0;
export function newBlockId(): string {
  counter += 1;
  return `b${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export const BLOCK_LABELS: Record<BlockType, string> = {
  heading: "Heading", richtext: "Text", image: "Image", imageCaption: "Image + caption", columns: "Columns",
  button: "Button", link: "Text link", resourceCard: "Resource card", download: "Download link", divider: "Divider",
  spacer: "Spacer", list: "List", announcement: "Highlight", signature: "Signature", social: "Social links",
  logo: "Brand logo", footer: "Footer",
};

export function createBlock(type: BlockType, overrides?: { style?: BlockStyle; props?: Record<string, any> }): EmailBlock {
  const base: Record<BlockType, { style: BlockStyle; props: Record<string, any> }> = {
    heading: { style: { fontSize: 24, fontWeight: 700, align: "left", spacing: 16 }, props: { text: "Your heading", level: 1 } },
    richtext: { style: { fontSize: 16, align: "left", spacing: 12 }, props: { html: "<p>Write your message here.</p>" } },
    image: { style: { align: "center", spacing: 16, width: 100 }, props: { src: "", alt: "", href: "", fit: "contain", ratio: 0.5 } },
    imageCaption: { style: { align: "center", spacing: 16, width: 100 }, props: { src: "", alt: "", caption: "Caption", href: "", fit: "contain", ratio: 0.5 } },
    columns: { style: { spacing: 16 }, props: { columns: [{ heading: "First", html: "<p>Column text</p>" }, { heading: "Second", html: "<p>Column text</p>" }] satisfies Column[] } },
    button: { style: { align: "left", spacing: 20, background: "#17402f", color: "#ffffff", fontSize: 15, fontWeight: 600 }, props: { label: "Learn more", href: "https://", radius: 6 } },
    link: { style: { align: "left", spacing: 12, fontSize: 15 }, props: { label: "Read more", href: "https://" } },
    resourceCard: { style: { spacing: 16, background: "#f4f7f5" }, props: { title: "Resource title", description: "A short explanation of what this resource contains.", thumbnail: "", thumbnailAlt: "", buttonLabel: "Get the resource", href: "https://" } },
    download: { style: { align: "left", spacing: 12, fontSize: 15 }, props: { label: "Download the file", href: "https://", meta: "PDF" } },
    divider: { style: { spacing: 20, color: "#dfe4e0" }, props: {} },
    spacer: { style: {}, props: { height: 24 } },
    list: { style: { fontSize: 16, spacing: 12 }, props: { ordered: false, items: ["First point", "Second point", "Third point"] } },
    announcement: { style: { spacing: 18, background: "#eef5f0", padding: 16 }, props: { title: "Important", html: "<p>Share something your readers must not miss.</p>" } },
    signature: { style: { spacing: 24, fontSize: 15 }, props: { prefix: "Best regards,", name: "Team Idrees", role: "" } },
    social: { style: { align: "left", spacing: 16 }, props: { links: [{ network: "WhatsApp", url: "https://" }] satisfies SocialLink[] } },
    logo: { style: { align: "left", spacing: 0, width: 30 }, props: { src: "", alt: "Study in Germany", text: "STUDY IN GERMANY", href: "" } },
    footer: { style: { spacing: 28, fontSize: 12, color: "#6b7670", align: "left" }, props: { address: "", note: "You are receiving this email because you subscribed to updates." } },
  };
  const d = base[type];
  return { id: newBlockId(), type, style: { ...d.style, ...overrides?.style }, props: JSON.parse(JSON.stringify({ ...d.props, ...overrides?.props })) };
}

export function emptyDoc(): EmailDoc {
  return { version: DOC_VERSION, settings: { ...DEFAULT_SETTINGS }, blocks: [createBlock("richtext"), createBlock("footer")] };
}

// ───────────── Sanitising ─────────────

const ALLOWED_TAGS = new Set(["p", "br", "b", "strong", "i", "em", "u", "a", "ul", "ol", "li", "h2", "h3", "blockquote"]);

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

const TOKEN_URL = /^\{\{(unsubscribeUrl|preferencesUrl|siteUrl)\}\}$/;

/** Returns a safe absolute URL (https/http/mailto/tel) or a recognised link token, otherwise "". */
export function safeUrl(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const v = raw.trim().slice(0, 2048);
  if (!v) return "";
  if (TOKEN_URL.test(v)) return v;
  if (/[\u0000-\u001f\u007f]/.test(v)) return "";
  try {
    const u = new URL(v);
    if (!["https:", "http:", "mailto:", "tel:"].includes(u.protocol)) return "";
    if ((u.protocol === "http:" || u.protocol === "https:") && (u.username || u.password)) return "";
    return u.protocol === "mailto:" || u.protocol === "tel:" ? v : u.toString();
  } catch {
    return "";
  }
}

function decodeEntities(s: string): string {
  return s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

/** Allow-list HTML sanitiser for rich text. Strips scripts, event handlers, styles, unknown tags and unsafe URLs. */
export function sanitizeHtml(input: unknown, maxLen = 20_000): string {
  if (typeof input !== "string") return "";
  const src = input
    .slice(0, maxLen)
    .replace(/<(script|style|iframe|object|embed|svg|math)[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");
  const out: string[] = [];
  const open: string[] = [];
  const re = /<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>|<|>|[^<>]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const whole = m[0];
    if (m[1]) {
      const tag = m[1].toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) continue;
      if (whole.startsWith("</")) {
        const idx = open.lastIndexOf(tag);
        if (idx === -1) continue;
        while (open.length > idx) out.push(`</${open.pop()}>`);
        continue;
      }
      if (tag === "br") {
        out.push("<br>");
        continue;
      }
      if (tag === "a") {
        const hm = /\bhref\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(m[2] || "");
        const href = safeUrl(decodeEntities(hm ? (hm[2] ?? hm[3] ?? hm[4] ?? "") : ""));
        if (!href) continue;
        out.push(`<a href="${escapeHtml(href)}">`);
        open.push("a");
        continue;
      }
      out.push(`<${tag}>`);
      open.push(tag);
    } else if (whole === "<" || whole === ">") {
      out.push(whole === "<" ? "&lt;" : "&gt;");
    } else {
      out.push(whole.replace(/&(?!(amp|lt|gt|quot|#39|nbsp);)/g, "&amp;"));
    }
  }
  while (open.length) out.push(`</${open.pop()}>`);
  return out.join("");
}

const str = (v: unknown, max = 500) => (typeof v === "string" ? v.slice(0, max) : "");
const num = (v: unknown, min: number, max: number, d?: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d;
};
const color = (v: unknown, d?: string) => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d);

function cleanStyle(s: any): BlockStyle {
  const o: BlockStyle = {};
  if (!s || typeof s !== "object") return o;
  if (s.fontSize !== undefined) o.fontSize = Math.round(num(s.fontSize, 10, 48, 16)!);
  if ([400, 500, 600, 700].includes(s.fontWeight)) o.fontWeight = s.fontWeight;
  const c = color(s.color);
  if (c) o.color = c;
  const b = color(s.background);
  if (b) o.background = b;
  if (["left", "center", "right"].includes(s.align)) o.align = s.align;
  if (s.padding !== undefined) o.padding = Math.round(num(s.padding, 0, 64, 0)!);
  if (s.spacing !== undefined) o.spacing = Math.round(num(s.spacing, 0, 96, 0)!);
  if (s.width !== undefined) o.width = Math.round(num(s.width, 10, 100, 100)!);
  return o;
}

function cleanProps(type: BlockType, p: any): Record<string, any> {
  p = p && typeof p === "object" ? p : {};
  switch (type) {
    case "heading": return { text: str(p.text, 300), level: [1, 2, 3].includes(p.level) ? p.level : 1 };
    case "richtext": return { html: sanitizeHtml(p.html) };
    case "image": return { src: safeUrl(p.src), alt: str(p.alt, 300), href: safeUrl(p.href), fit: p.fit === "cover" ? "cover" : "contain", ratio: num(p.ratio, 0.1, 3, 0.5), assetId: str(p.assetId, 40) };
    case "imageCaption": return { src: safeUrl(p.src), alt: str(p.alt, 300), caption: str(p.caption, 400), href: safeUrl(p.href), fit: p.fit === "cover" ? "cover" : "contain", ratio: num(p.ratio, 0.1, 3, 0.5), assetId: str(p.assetId, 40) };
    case "columns": return { columns: (Array.isArray(p.columns) ? p.columns : []).slice(0, 3).map((c: any) => ({ heading: str(c?.heading, 200), html: sanitizeHtml(c?.html, 5000), image: safeUrl(c?.image), imageAlt: str(c?.imageAlt, 300) })) };
    case "button": return { label: str(p.label, 120), href: safeUrl(p.href), radius: num(p.radius, 0, 32, 6) };
    case "link": return { label: str(p.label, 200), href: safeUrl(p.href) };
    case "resourceCard": return { title: str(p.title, 200), description: str(p.description, 600), thumbnail: safeUrl(p.thumbnail), thumbnailAlt: str(p.thumbnailAlt, 200), buttonLabel: str(p.buttonLabel, 80), href: safeUrl(p.href), resourceId: str(p.resourceId, 40) };
    case "download": return { label: str(p.label, 200), href: safeUrl(p.href), meta: str(p.meta, 80), resourceId: str(p.resourceId, 40) };
    case "divider": return {};
    case "spacer": return { height: Math.round(num(p.height, 4, 120, 24)!) };
    case "list": return { ordered: !!p.ordered, items: (Array.isArray(p.items) ? p.items : []).slice(0, 30).map((i: unknown) => str(i, 400)) };
    case "announcement": return { title: str(p.title, 200), html: sanitizeHtml(p.html, 5000) };
    case "signature": return { prefix: str(p.prefix, 120), name: str(p.name, 120), role: str(p.role, 160) };
    case "social": return { links: (Array.isArray(p.links) ? p.links : []).slice(0, 8).map((l: any) => ({ network: str(l?.network, 30), url: safeUrl(l?.url) })) };
    case "logo": return { src: safeUrl(p.src), alt: str(p.alt, 200), text: str(p.text, 80), href: safeUrl(p.href) };
    case "footer": return { address: str(p.address, 300), note: str(p.note, 400) };
  }
}

/** Validates and sanitises an untrusted document (from the browser, an import or a template). Never throws on bad content. */
export function sanitizeDoc(input: unknown): EmailDoc {
  const raw: any = input && typeof input === "object" ? input : {};
  const s = raw.settings && typeof raw.settings === "object" ? raw.settings : {};
  const settings: EmailDocSettings = {
    width: Math.round(num(s.width, 480, 680, 600)!),
    pageBackground: color(s.pageBackground, DEFAULT_SETTINGS.pageBackground)!,
    contentBackground: color(s.contentBackground, DEFAULT_SETTINGS.contentBackground)!,
    textColor: color(s.textColor, DEFAULT_SETTINGS.textColor)!,
    linkColor: color(s.linkColor, DEFAULT_SETTINGS.linkColor)!,
    fontFamily: FONT_STACKS.some((f) => f.value === s.fontFamily) ? s.fontFamily : DEFAULT_SETTINGS.fontFamily,
  };
  const blocks: EmailBlock[] = [];
  const seen = new Set<string>();
  for (const b of (Array.isArray(raw.blocks) ? raw.blocks : []).slice(0, 150)) {
    if (!b || !BLOCK_TYPES.includes(b.type)) continue;
    let id = typeof b.id === "string" && /^[\w-]{1,40}$/.test(b.id) ? b.id : newBlockId();
    if (seen.has(id)) id = newBlockId();
    seen.add(id);
    blocks.push({ id, type: b.type, style: cleanStyle(b.style), props: cleanProps(b.type, b.props) });
  }
  return { version: DOC_VERSION, settings, blocks };
}

/** Collects every http(s) URL in the document (links, images) for preflight link checks. */
export function collectUrls(doc: EmailDoc): { kind: "link" | "image"; url: string; blockId: string }[] {
  const out: { kind: "link" | "image"; url: string; blockId: string }[] = [];
  const add = (kind: "link" | "image", url: string, blockId: string) => {
    if (/^https?:/i.test(url)) out.push({ kind, url, blockId });
  };
  for (const b of doc.blocks) {
    const p = b.props;
    if (p.href) add("link", p.href, b.id);
    for (const k of ["src", "thumbnail"]) if (p[k]) add("image", p[k], b.id);
    for (const c of p.columns || []) if (c.image) add("image", c.image, b.id);
    for (const l of p.links || []) if (l.url) add("link", l.url, b.id);
    for (const h of [p.html, ...(p.columns || []).map((c: Column) => c.html)]) {
      if (typeof h === "string") for (const m of h.matchAll(/href="([^"]+)"/g)) add("link", decodeEntities(m[1]), b.id);
    }
  }
  return out;
}
