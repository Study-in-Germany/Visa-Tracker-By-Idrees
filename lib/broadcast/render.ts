import { escapeHtml, safeUrl, type Column, type EmailBlock, type EmailDoc } from "./blocks";
import { personalize, type RecipientVars } from "./personalize";

export type RenderContext = {
  recipient: RecipientVars;
  previewText?: string;
  unsubscribeUrl: string;
  preferencesUrl: string;
  siteUrl: string;
  /** Wrap outbound links (click tracking). Receives an absolute URL, returns the URL to emit. */
  wrapLink?: (url: string) => string;
  /** Marks the output as an in-editor/preview render (adds nothing to the HTML but allows empty URLs). */
  preview?: boolean;
};

const px = (n: number | undefined, d: number) => `${Math.round(n ?? d)}px`;

function resolveUrl(raw: string, ctx: RenderContext): string {
  if (!raw) return "";
  const t = raw.replace("{{unsubscribeUrl}}", ctx.unsubscribeUrl).replace("{{preferencesUrl}}", ctx.preferencesUrl).replace("{{siteUrl}}", ctx.siteUrl);
  const safe = safeUrl(t);
  if (!safe) return "";
  const out = /^https?:/i.test(safe) && ctx.wrapLink && safe !== ctx.unsubscribeUrl && safe !== ctx.preferencesUrl ? ctx.wrapLink(safe) : safe;
  return out;
}

/** Rich-text HTML (already sanitised) → email-safe HTML with inline link styling and personalisation. */
function richHtml(html: string, ctx: RenderContext, color: string, linkColor: string, size: number): string {
  let out = personalize(html, ctx.recipient, true);
  out = out.replace(/<a href="([^"]*)">/g, (_m, href: string) => {
    const url = resolveUrl(href.replace(/&amp;/g, "&"), ctx);
    return url ? `<a href="${escapeHtml(url)}" style="color:${linkColor};text-decoration:underline;">` : "<a>";
  });
  const base = `margin:0 0 12px 0;font-size:${size}px;line-height:1.6;color:${color};`;
  return out
    .replace(/<p>/g, `<p style="${base}">`)
    .replace(/<h2>/g, `<h2 style="margin:0 0 10px 0;font-size:${Math.round(size * 1.35)}px;line-height:1.3;color:${color};">`)
    .replace(/<h3>/g, `<h3 style="margin:0 0 8px 0;font-size:${Math.round(size * 1.15)}px;line-height:1.3;color:${color};">`)
    .replace(/<ul>/g, `<ul style="margin:0 0 12px 0;padding-left:22px;font-size:${size}px;line-height:1.6;color:${color};">`)
    .replace(/<ol>/g, `<ol style="margin:0 0 12px 0;padding-left:22px;font-size:${size}px;line-height:1.6;color:${color};">`)
    .replace(/<blockquote>/g, `<blockquote style="margin:0 0 12px 0;padding-left:12px;border-left:3px solid #cfd8d2;font-size:${size}px;line-height:1.6;color:${color};">`);
}

function imgTag(src: string, alt: string, widthPx: number, ratio: number, fit: string, ctx: RenderContext): string {
  if (!src) {
    if (!ctx.preview) return "";
    return `<div style="width:${widthPx}px;max-width:100%;height:${Math.round(widthPx * ratio)}px;background:#e8eeea;color:#8a9890;font-size:12px;line-height:${Math.round(widthPx * ratio)}px;text-align:center;">Add an image</div>`;
  }
  const h = Math.round(widthPx * ratio);
  const cover = fit === "cover";
  // Explicit width/height attrs keep Outlook layout stable; max-width + height:auto keep it responsive and undistorted.
  return cover
    ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" width="${widthPx}" height="${h}" style="display:block;width:${widthPx}px;max-width:100%;height:auto;border:0;outline:none;object-fit:cover;" />`
    : `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" width="${widthPx}" style="display:block;width:${widthPx}px;max-width:100%;height:auto;border:0;outline:none;" />`;
}

const alignAttr = (a?: string) => (a === "center" || a === "right" ? a : "left");

function wrapRow(b: EmailBlock, inner: string, extraPad = 0): string {
  const s = b.style;
  const padTop = s.spacing ?? 12;
  const pad = s.padding ?? 0;
  const bg = s.background && b.type !== "button" ? ` bgcolor="${s.background}"` : "";
  // Spacing is a padding-top row so it survives clients that strip margins.
  return `<tr><td class="px" style="padding:${padTop}px 32px 0 32px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td${bg} align="${alignAttr(s.align)}" style="padding:${pad + extraPad}px;${s.background && b.type !== "button" ? `background:${s.background};border-radius:6px;` : ""}text-align:${alignAttr(s.align)};">${inner}</td></tr></table></td></tr>`;
}

function renderBlock(b: EmailBlock, doc: EmailDoc, ctx: RenderContext): string {
  const { settings } = doc;
  const s = b.style;
  const p = b.props;
  const text = s.color || settings.textColor;
  const link = settings.linkColor;
  const contentW = settings.width - 64;
  switch (b.type) {
    case "heading": {
      const size = s.fontSize ?? (p.level === 1 ? 26 : p.level === 2 ? 21 : 17);
      return wrapRow(b, `<h${p.level} style="margin:0;font-size:${size}px;line-height:1.25;font-weight:${s.fontWeight ?? 700};color:${text};">${personalize(escapeHtml(p.text || ""), ctx.recipient, true)}</h${p.level}>`);
    }
    case "richtext":
      return wrapRow(b, richHtml(p.html || "", ctx, text, link, s.fontSize ?? 16).replace(/margin:0 0 12px 0;/, "margin:0 0 12px 0;"));
    case "image":
    case "imageCaption": {
      const w = Math.round((contentW * (s.width ?? 100)) / 100);
      const img = imgTag(p.src, personalize(p.alt || "", ctx.recipient, false), w, p.ratio ?? 0.5, p.fit, ctx);
      const href = p.href ? resolveUrl(p.href, ctx) : "";
      const body = href && p.src ? `<a href="${escapeHtml(href)}" style="text-decoration:none;">${img}</a>` : img;
      const caption = b.type === "imageCaption" && p.caption ? `<p style="margin:8px 0 0 0;font-size:13px;line-height:1.5;color:#68756e;">${personalize(escapeHtml(p.caption), ctx.recipient, true)}</p>` : "";
      const wrapped = s.align === "center" ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td>${body}</td></tr></table>` : body;
      return wrapRow({ ...b, style: { ...s, background: undefined } }, wrapped + caption);
    }
    case "columns": {
      const cols: Column[] = p.columns || [];
      if (!cols.length) return "";
      const cw = Math.floor((contentW - (cols.length - 1) * 16) / cols.length);
      const cells = cols.map((c) => {
        const img = c.image ? `<div style="margin:0 0 10px 0;">${imgTag(c.image, c.imageAlt || "", cw, 0.6, "contain", ctx)}</div>` : "";
        const h = c.heading ? `<p style="margin:0 0 6px 0;font-size:${(s.fontSize ?? 16) + 1}px;font-weight:700;color:${text};">${personalize(escapeHtml(c.heading), ctx.recipient, true)}</p>` : "";
        return `<td class="col" valign="top" width="${cw}" style="width:${cw}px;padding:0 ${cols.length > 1 ? 8 : 0}px 12px 0;">${img}${h}${richHtml(c.html || "", ctx, text, link, 15)}</td>`;
      });
      return wrapRow(b, `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${cells.join("")}</tr></table>`);
    }
    case "button": {
      const href = resolveUrl(p.href, ctx);
      if (!href && !ctx.preview) return "";
      const bg = s.background || "#17402f";
      const fg = s.color || "#ffffff";
      const wPct = s.width && s.width < 100 ? ` width="${s.width}%"` : "";
      const btn = `<table role="presentation" cellpadding="0" cellspacing="0" border="0"${wPct} ${s.align === "center" ? 'align="center"' : s.align === "right" ? 'align="right"' : ""}><tr><td bgcolor="${bg}" style="background:${bg};border-radius:${p.radius ?? 6}px;text-align:center;"><a href="${escapeHtml(href || "#")}" style="display:inline-block;padding:13px 24px;font-size:${s.fontSize ?? 15}px;font-weight:${s.fontWeight ?? 600};line-height:1.2;color:${fg};text-decoration:none;border-radius:${p.radius ?? 6}px;">${personalize(escapeHtml(p.label || ""), ctx.recipient, true)}</a></td></tr></table>`;
      return wrapRow({ ...b, style: { ...s, background: undefined } }, btn);
    }
    case "link": {
      const href = resolveUrl(p.href, ctx);
      if (!href && !ctx.preview) return "";
      return wrapRow(b, `<a href="${escapeHtml(href || "#")}" style="font-size:${s.fontSize ?? 15}px;color:${link};text-decoration:underline;">${personalize(escapeHtml(p.label || ""), ctx.recipient, true)}</a>`);
    }
    case "download": {
      const href = resolveUrl(p.href, ctx);
      if (!href && !ctx.preview) return "";
      const meta = p.meta ? ` <span style="color:#68756e;font-size:13px;">(${escapeHtml(p.meta)})</span>` : "";
      return wrapRow(b, `<a href="${escapeHtml(href || "#")}" style="font-size:${s.fontSize ?? 15}px;font-weight:600;color:${link};text-decoration:underline;">${personalize(escapeHtml(p.label || ""), ctx.recipient, true)}</a>${meta}`);
    }
    case "resourceCard": {
      const href = resolveUrl(p.href, ctx);
      const thumb = p.thumbnail ? `<td class="col" width="120" valign="top" style="width:120px;padding:0 16px 0 0;">${imgTag(p.thumbnail, p.thumbnailAlt || p.title || "", 120, 1.3, "contain", ctx)}</td>` : "";
      const btn = href || ctx.preview ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${link}" style="background:${link};border-radius:6px;"><a href="${escapeHtml(href || "#")}" style="display:inline-block;padding:10px 18px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;">${escapeHtml(p.buttonLabel || "Open")}</a></td></tr></table>` : "";
      return wrapRow({ ...b, style: { ...s, padding: s.padding ?? 16, align: "left" } }, `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${thumb}<td class="col" valign="top"><p style="margin:0 0 6px 0;font-size:17px;font-weight:700;color:${text};">${escapeHtml(p.title || "")}</p><p style="margin:0 0 12px 0;font-size:14px;line-height:1.55;color:${text};">${personalize(escapeHtml(p.description || ""), ctx.recipient, true)}</p>${btn}</td></tr></table>`);
    }
    case "divider":
      return `<tr><td class="px" style="padding:${s.spacing ?? 20}px 32px 0 32px;"><div style="height:1px;line-height:1px;font-size:1px;background:${s.color || "#dfe4e0"};">&nbsp;</div></td></tr>`;
    case "spacer":
      return `<tr><td style="height:${p.height ?? 24}px;line-height:${p.height ?? 24}px;font-size:1px;">&nbsp;</td></tr>`;
    case "list": {
      const tag = p.ordered ? "ol" : "ul";
      const items = (p.items || []).filter(Boolean).map((i: string) => `<li style="margin:0 0 6px 0;">${personalize(escapeHtml(i), ctx.recipient, true)}</li>`).join("");
      return wrapRow(b, `<${tag} style="margin:0;padding-left:22px;font-size:${s.fontSize ?? 16}px;line-height:1.6;color:${text};text-align:left;">${items}</${tag}>`);
    }
    case "announcement": {
      const title = p.title ? `<p style="margin:0 0 6px 0;font-size:${(s.fontSize ?? 16) + 1}px;font-weight:700;color:${text};text-align:left;">${personalize(escapeHtml(p.title), ctx.recipient, true)}</p>` : "";
      return wrapRow({ ...b, style: { ...s, align: "left", padding: s.padding ?? 16 } }, title + richHtml(p.html || "", ctx, text, link, s.fontSize ?? 15));
    }
    case "signature": {
      const prefix = p.prefix ? `<p style="margin:0 0 4px 0;">${personalize(escapeHtml(p.prefix), ctx.recipient, true)}</p>` : "";
      const role = p.role ? `<p style="margin:2px 0 0 0;color:#68756e;font-size:13px;">${escapeHtml(p.role)}</p>` : "";
      return wrapRow(b, `<div style="font-size:${s.fontSize ?? 15}px;line-height:1.5;color:${text};text-align:left;">${prefix}<p style="margin:0;font-weight:700;">${escapeHtml(p.name || "")}</p>${role}</div>`);
    }
    case "social": {
      const links = (p.links || []).map((l: { network: string; url: string }) => ({ n: l.network, u: resolveUrl(l.url, ctx) })).filter((l: { u: string }) => l.u);
      if (!links.length) return "";
      return wrapRow(b, links.map((l: { n: string; u: string }) => `<a href="${escapeHtml(l.u)}" style="font-size:13px;font-weight:600;color:${link};text-decoration:underline;margin-right:14px;">${escapeHtml(l.n)}</a>`).join(""));
    }
    case "logo": {
      const href = p.href ? resolveUrl(p.href, ctx) : "";
      const w = Math.round((contentW * (s.width ?? 30)) / 100);
      const inner = p.src
        ? imgTag(p.src, p.alt || "", w, 0.35, "contain", ctx)
        : `<span style="font-size:13px;letter-spacing:1.5px;font-weight:700;color:${text};">${escapeHtml(p.text || "")}</span>`;
      return wrapRow(b, href ? `<a href="${escapeHtml(href)}" style="text-decoration:none;">${inner}</a>` : inner);
    }
    case "footer":
      return renderFooter(b, ctx);
  }
}

function renderFooter(b: EmailBlock, ctx: RenderContext): string {
  const s = b.style;
  const color = s.color || "#6b7670";
  const p = b.props;
  const lines = [
    p.note ? `<p style="margin:0 0 6px 0;">${escapeHtml(p.note)}</p>` : "",
    p.address ? `<p style="margin:0 0 6px 0;">${escapeHtml(p.address)}</p>` : "",
    `<p style="margin:0;"><a href="${escapeHtml(ctx.unsubscribeUrl)}" style="color:${color};text-decoration:underline;">Unsubscribe</a> &nbsp;·&nbsp; <a href="${escapeHtml(ctx.preferencesUrl)}" style="color:${color};text-decoration:underline;">Email preferences</a></p>`,
  ].join("");
  return `<tr><td class="px" style="padding:${s.spacing ?? 28}px 32px 28px 32px;"><div style="border-top:1px solid #e3e8e5;padding-top:14px;font-size:${s.fontSize ?? 12}px;line-height:1.6;color:${color};text-align:${alignAttr(s.align)};">${lines}</div></td></tr>`;
}

/** A marketing email must always carry unsubscribe links, so a footer is appended when the author removed it. */
export function withMandatoryFooter(doc: EmailDoc): EmailDoc {
  if (doc.blocks.some((b) => b.type === "footer")) return doc;
  return { ...doc, blocks: [...doc.blocks, { id: "footer_auto", type: "footer", style: { spacing: 28, fontSize: 12, color: "#6b7670", align: "left" }, props: { address: "", note: "" } }] };
}

export function renderEmailHtml(input: EmailDoc, ctx: RenderContext): string {
  const doc = withMandatoryFooter(input);
  const { settings } = doc;
  const rows = doc.blocks.map((b) => renderBlock(b, doc, ctx)).join("\n");
  const pre = ctx.previewText ? personalize(escapeHtml(ctx.previewText), ctx.recipient, true) : "";
  const preheader = pre
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:${settings.pageBackground};">${pre}${"&zwnj;&nbsp;".repeat(40)}</div>`
    : "";
  return `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="color-scheme" content="light dark" />
<meta name="supported-color-schemes" content="light dark" />
<title></title>
<style>
  body{margin:0;padding:0;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
  img{-ms-interpolation-mode:bicubic;}
  a{word-break:break-word;}
  @media only screen and (max-width:620px){
    .container{width:100% !important;}
    .px{padding-left:20px !important;padding-right:20px !important;}
    .col{display:block !important;width:100% !important;padding-right:0 !important;}
  }
  @media (prefers-color-scheme: dark){
    .body-bg{background:#121513 !important;}
    .container{background:#1b1f1c !important;}
  }
</style>
</head>
<body class="body-bg" style="margin:0;padding:0;background:${settings.pageBackground};">
${preheader}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="body-bg" bgcolor="${settings.pageBackground}" style="background:${settings.pageBackground};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" class="container" width="${settings.width}" cellpadding="0" cellspacing="0" border="0" bgcolor="${settings.contentBackground}" style="width:${settings.width}px;max-width:100%;background:${settings.contentBackground};border-radius:8px;font-family:${settings.fontFamily};color:${settings.textColor};">
<tr><td style="height:28px;line-height:28px;font-size:1px;">&nbsp;</td></tr>
${rows}
<tr><td style="height:8px;line-height:8px;font-size:1px;">&nbsp;</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

function stripTags(html: string): string {
  return html
    .replace(/<a href="([^"]*)">([\s\S]*?)<\/a>/g, (_m, h: string, t: string) => {
      const label = t.replace(/<[^>]+>/g, "");
      const url = h.replace(/&amp;/g, "&");
      return label.trim() === url ? url : `${label} (${url})`;
    })
    .replace(/<li>/g, "\n- ")
    .replace(/<\/(p|h2|h3|blockquote|ul|ol)>/g, "\n\n")
    .replace(/<br>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}

/** Meaningful plain-text alternative generated from the same document. */
export function renderEmailText(input: EmailDoc, ctx: RenderContext): string {
  const doc = withMandatoryFooter(input);
  const P = (t: string) => personalize(t, ctx.recipient, false);
  const out: string[] = [];
  for (const b of doc.blocks) {
    const p = b.props;
    switch (b.type) {
      case "heading": out.push(P(p.text || "").toUpperCase()); break;
      case "richtext": out.push(P(stripTags(personalize(p.html || "", ctx.recipient, true)).trim())); break;
      case "imageCaption": if (p.caption) out.push(P(p.caption)); break;
      case "columns": for (const c of p.columns || []) out.push([c.heading, stripTags(personalize(c.html || "", ctx.recipient, true)).trim()].filter(Boolean).join("\n")); break;
      case "button": case "link": case "download": { const u = resolveUrl(p.href, ctx); if (u && p.label) out.push(`${P(p.label)}: ${u}`); break; }
      case "resourceCard": { const u = resolveUrl(p.href, ctx); out.push([p.title, p.description && P(p.description), u].filter(Boolean).join("\n")); break; }
      case "list": out.push((p.items || []).filter(Boolean).map((i: string, n: number) => `${p.ordered ? `${n + 1}.` : "-"} ${P(i)}`).join("\n")); break;
      case "announcement": out.push([p.title && P(p.title), stripTags(personalize(p.html || "", ctx.recipient, true)).trim()].filter(Boolean).join("\n")); break;
      case "signature": out.push([p.prefix && P(p.prefix), p.name, p.role].filter(Boolean).join("\n")); break;
      case "social": for (const l of p.links || []) { const u = resolveUrl(l.url, ctx); if (u) out.push(`${l.network}: ${u}`); } break;
      case "logo": if (p.text && !p.src) out.push(p.text); break;
      case "divider": out.push("----------"); break;
      case "footer": out.push([p.note, p.address].filter(Boolean).join("\n")); break;
      default: break;
    }
  }
  out.push(`Unsubscribe: ${ctx.unsubscribeUrl}\nEmail preferences: ${ctx.preferencesUrl}`);
  return out.filter(Boolean).join("\n\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

/** Renders one block with the same markup the real email uses, for the live editing canvas. */
export function renderBlockPreview(block: EmailBlock, doc: EmailDoc, ctx: RenderContext): string {
  const row = renderBlock(block, doc, { ...ctx, preview: true });
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;font-family:${doc.settings.fontFamily};color:${doc.settings.textColor};"><tbody>${row}</tbody></table>`;
}
