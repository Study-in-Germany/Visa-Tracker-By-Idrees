/**
 * Email design system for "Study in Germany by Idrees".
 *
 * Everything here returns plain table-based HTML with inline styles (Gmail / Outlook / Apple Mail safe).
 * Decoration is built from real HTML (table cells, borders, unicode) – never a single big image – so all
 * text, codes and buttons stay readable with images blocked. The head <style> only adds progressive
 * enhancements (mobile padding, dark mode); every message is complete without it.
 */

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export const C = {
  ink: "#14110F",
  paper: "#FBF7EE",
  surface: "#FFFFFF",
  cream: "#F3EEE2",
  line: "#E4DCCB",
  mute: "#6B645A",
  red: "#D4261C",
  gold: "#FFCE00",
  goldDeep: "#8A6A00",
  green: "#2F7D5B",
} as const;

export const SERIF = "Georgia,'Times New Roman',Times,serif";
export const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
export const MONO = "'SFMono-Regular',Menlo,Consolas,'Liberation Mono',monospace";

export function getSiteUrl(): string {
  return (process.env.SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
}

const e = escapeHtml;

/* ───────────── Small helpers ───────────── */

/** Three-stripe German flag accent, built from table cells. */
export function flagStripe(width = 36, height = 4): string {
  const cell = (bg: string) => `<td width="${Math.round(width / 3)}" height="${height}" style="background:${bg};font-size:0;line-height:0;">&nbsp;</td>`;
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>${cell("#000000")}${cell("#DD0000")}${cell("#FFCE00")}</tr></table>`;
}

export function spacer(h: number): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td height="${h}" style="height:${h}px;font-size:0;line-height:0;">&nbsp;</td></tr></table>`;
}

/* ───────────── Canvas / shell ───────────── */

export type ShellOptions = {
  title: string;
  preheader: string;
  /** Full-bleed top region (brand header + hero). */
  top: string;
  /** Reading column content. */
  body: string;
  footer: string;
  /** Page background for the area below the hero. */
  background?: string;
  /** Maximum reading width. Security mails use a narrower column. */
  width?: number;
};

/**
 * Full-width canvas: the hero runs edge-to-edge, text sits in a fluid column capped at `width`.
 * An MSO ghost table keeps Outlook (Word renderer) at the same width.
 */
export function shell(o: ShellOptions): string {
  const w = o.width ?? 560;
  const bg = o.background ?? C.paper;
  const col = (inner: string) => `
<!--[if mso]><table role="presentation" align="center" width="${w}" cellspacing="0" cellpadding="0" border="0"><tr><td><![endif]-->
<div style="max-width:${w}px;margin:0 auto;">${inner}</div>
<!--[if mso]></td></tr></table><![endif]-->`;
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta name="x-apple-disable-message-reformatting" />
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no" />
<meta name="color-scheme" content="light dark" />
<meta name="supported-color-schemes" content="light dark" />
<title>${e(o.title)}</title>
<style>
  body{margin:0!important;padding:0!important;width:100%!important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
  table{border-collapse:collapse;mso-table-lspace:0;mso-table-rspace:0}
  img{border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic}
  a{color:inherit}
  @media only screen and (max-width:480px){
    .px{padding-left:22px!important;padding-right:22px!important}
    .h1{font-size:34px!important;line-height:1.08!important}
    .code{font-size:36px!important;letter-spacing:8px!important}
    .stack{display:block!important;width:100%!important}
    .btn a{display:block!important}
  }
  @media (prefers-color-scheme:dark){
    .bg{background:#0E0C0B!important}
    .surface{background:#17140F!important}
    .ink{color:#F3EEE2!important}
    .mute{color:#A59D8E!important}
    .line{border-color:#2D2820!important}
    .btn-cell{background:#FFCE00!important}
    .btn-cell a{color:#14110F!important}
    .code-box{background:#17140F!important;border-color:#3A3326!important}
  }
</style>
</head>
<body class="bg" style="margin:0;padding:0;background:${bg};font-family:${SANS};color:${C.ink};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:${bg};">${e(o.preheader)}${"&zwnj;&nbsp;".repeat(40)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" class="bg" style="background:${bg};">
  <tr><td align="center" style="padding:0;">
    ${o.top}
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td class="px" style="padding:0 28px;">${col(o.body)}</td></tr></table>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td class="px" style="padding:0 28px;">${col(o.footer)}</td></tr></table>
  </td></tr>
</table>
</body>
</html>`;
}

/* ───────────── Brand header ───────────── */

export function brandHeader(opts: { onDark?: boolean; width?: number } = {}): string {
  const color = opts.onDark ? C.cream : C.ink;
  const sub = opts.onDark ? "#B9B0A0" : C.mute;
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td class="px" style="padding:22px 28px 0;">
    <!--[if mso]><table role="presentation" align="center" width="${opts.width ?? 560}"><tr><td><![endif]-->
    <div style="max-width:${opts.width ?? 560}px;margin:0 auto;">
      ${flagStripe(30, 3)}
      <div style="padding-top:10px;font-family:${SERIF};font-size:17px;letter-spacing:.2px;color:${color};" class="ink">Visa Tracker <span style="font-family:${SANS};font-size:12px;color:${sub};letter-spacing:.3px;" class="mute">&nbsp;by Idrees</span></div>
    </div>
    <!--[if mso]></td></tr></table><![endif]-->
  </td></tr></table>`;
}

/* ───────────── Hero + celebration ───────────── */

/** Deterministic confetti rows built from real table cells (no image, no JS). */
export function confetti(rows = 3, onDark = true): string {
  const palette = onDark ? [C.gold, C.red, "#F3EEE2", "#2F7D5B", "#FFFFFF"] : [C.gold, C.red, C.ink, C.green];
  const cols = 24;
  let out = "";
  for (let r = 0; r < rows; r++) {
    let tds = "";
    for (let c = 0; c < cols; c++) {
      const n = Math.abs(Math.sin((r + 1) * 12.9898 + (c + 1) * 78.233) * 43758.5453) % 1;
      const filled = n > 0.45;
      const w = 4 + Math.floor(n * 100) % 5;
      const color = palette[Math.floor(n * 1000) % palette.length];
      tds += filled
        ? `<td width="${Math.round(100 / cols)}%" align="center" style="font-size:0;line-height:0;padding:${r % 2 ? 2 : 0}px 0 ${r % 2 ? 0 : 2}px;"><span style="display:inline-block;width:${w}px;height:${w + (c % 3) * 2}px;background:${color};${c % 4 === 0 ? "border-radius:50%;" : ""}">&nbsp;</span></td>`
        : `<td width="${Math.round(100 / cols)}%" style="font-size:0;line-height:0;">&nbsp;</td>`;
    }
    out += `<tr>${tds}</tr><tr><td colspan="${cols}" height="${6 + (r % 2) * 4}" style="font-size:0;line-height:0;">&nbsp;</td></tr>`;
  }
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" aria-hidden="true">${out}</table>`;
}

/** Dotted route line: "Islamabad ····· ✈ ····· Germany" – real text, works with images off. */
export function flightRoute(from: string): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
    <td style="font-family:${SANS};font-size:12px;letter-spacing:1.6px;text-transform:uppercase;color:#B9B0A0;white-space:nowrap;" class="mute">${e(from)}</td>
    <td width="50%" style="padding:0 10px;"><div style="border-top:2px dotted #6B645A;height:0;line-height:0;font-size:0;">&nbsp;</div></td>
    <td style="font-size:16px;color:${C.gold};line-height:1;">&#9992;</td>
    <td width="50%" style="padding:0 10px;"><div style="border-top:2px dotted #6B645A;height:0;line-height:0;font-size:0;">&nbsp;</div></td>
    <td style="font-family:${SANS};font-size:12px;letter-spacing:1.6px;text-transform:uppercase;color:${C.cream};white-space:nowrap;">Germany</td>
  </tr></table>`;
}

export function hero(opts: {
  eyebrow?: string;
  headline: string;
  sub?: string;
  dark?: boolean;
  celebrate?: boolean;
  route?: string;
  width?: number;
}): string {
  const dark = opts.dark ?? true;
  const bg = dark ? C.ink : C.paper;
  const fg = dark ? C.cream : C.ink;
  const sub = dark ? "#C9C0AF" : C.mute;
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:${bg};"><tr><td style="background:${bg};">
    ${brandHeader({ onDark: dark, width: opts.width })}
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td class="px" style="padding:0 28px;">
      <!--[if mso]><table role="presentation" align="center" width="${opts.width ?? 560}"><tr><td><![endif]-->
      <div style="max-width:${opts.width ?? 560}px;margin:0 auto;">
        ${opts.celebrate ? `<div style="padding-top:18px;">${confetti(2)}</div>` : spacer(26)}
        ${opts.eyebrow ? `<div style="font-family:${SANS};font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${C.gold};padding-bottom:10px;">${e(opts.eyebrow)}</div>` : ""}
        <h1 class="h1 ink" style="margin:0;font-family:${SERIF};font-weight:400;font-size:44px;line-height:1.05;letter-spacing:-.8px;color:${fg};">${opts.headline}</h1>
        ${opts.sub ? `<p class="mute" style="margin:14px 0 0;font-family:${SERIF};font-style:italic;font-size:19px;line-height:1.4;color:${sub};">${opts.sub}</p>` : ""}
        ${opts.route ? `<div style="padding-top:26px;">${flightRoute(opts.route)}</div>` : ""}
        ${spacer(opts.celebrate ? 34 : 30)}
      </div>
      <!--[if mso]></td></tr></table><![endif]-->
    </td></tr></table>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
      <td width="33.33%" height="5" style="background:#000000;font-size:0;line-height:0;">&nbsp;</td>
      <td width="33.33%" height="5" style="background:#DD0000;font-size:0;line-height:0;">&nbsp;</td>
      <td width="33.34%" height="5" style="background:#FFCE00;font-size:0;line-height:0;">&nbsp;</td>
    </tr></table>
  </td></tr></table>`;
}

/* ───────────── Body components ───────────── */

export function greeting(name: string): string {
  return `<p class="ink" style="margin:0 0 14px;font-family:${SANS};font-size:16px;line-height:1.6;color:${C.ink};">Hi ${e(name)},</p>`;
}

export function paragraph(html: string, opts: { mute?: boolean; size?: number } = {}): string {
  return `<p class="${opts.mute ? "mute" : "ink"}" style="margin:0 0 16px;font-family:${SANS};font-size:${opts.size ?? 16}px;line-height:1.65;color:${opts.mute ? C.mute : "#2A2622"};">${html}</p>`;
}

export function sectionTitle(text: string): string {
  return `<h2 class="ink" style="margin:26px 0 8px;font-family:${SERIF};font-weight:400;font-size:24px;line-height:1.2;color:${C.ink};">${e(text)}</h2>`;
}

export function primaryButton(label: string, href: string, opts: { onDark?: boolean } = {}): string {
  const bg = opts.onDark ? C.gold : C.ink;
  const fg = opts.onDark ? C.ink : C.cream;
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" class="btn" style="margin:6px 0 4px;"><tr>
    <td class="btn-cell" align="center" bgcolor="${bg}" style="background:${bg};border-radius:999px;">
      <!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" href="${e(href)}" style="height:50px;v-text-anchor:middle;width:240px;" arcsize="50%" stroke="f" fillcolor="${bg}"><w:anchorlock/><center style="color:${fg};font-family:Arial,sans-serif;font-size:16px;font-weight:bold;">${e(label)}</center></v:roundrect><![endif]-->
      <!--[if !mso]><!--><a href="${e(href)}" target="_blank" rel="noopener" style="display:inline-block;padding:15px 30px;font-family:${SANS};font-size:16px;font-weight:600;line-height:20px;color:${fg};text-decoration:none;border-radius:999px;">${e(label)} &rarr;</a><!--<![endif]-->
    </td></tr></table>`;
}

export function secondaryLink(label: string, href: string): string {
  return `<p style="margin:14px 0 0;font-family:${SANS};font-size:14px;"><a href="${e(href)}" target="_blank" rel="noopener" class="ink" style="color:${C.ink};text-decoration:underline;text-underline-offset:3px;">${e(label)}</a></p>`;
}

/**
 * Boarding-pass style journey reference. Typography does the separating – no bordered data table.
 * Dashed tear-off line splits the route details from the tracking ID.
 */
export function journeyReference(opts: {
  passenger: string;
  trackingId: string;
  embassy: string;
  status: string;
}): string {
  const label = (t: string) =>
    `<div style="font-family:${SANS};font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#9B9384;">${t}</div>`;
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:6px 0 22px;"><tr>
    <td width="6" style="background:#DD0000;border-radius:6px 0 0 6px;font-size:0;line-height:0;">&nbsp;</td>
    <td bgcolor="${C.ink}" style="background:${C.ink};border-radius:0 14px 14px 0;padding:0;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        <tr><td style="padding:20px 22px 16px;">
          ${label("Journey pass")}
          <div style="font-family:${SERIF};font-size:21px;line-height:1.25;color:${C.cream};padding-top:4px;">${e(opts.passenger)}</div>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:16px;"><tr>
            <td class="stack" valign="top" style="padding-bottom:6px;">${label("Embassy")}<div style="font-family:${SANS};font-size:15px;color:${C.cream};padding-top:3px;">${e(opts.embassy)}</div></td>
            <td class="stack" valign="top" style="padding-bottom:6px;">${label("Status")}<div style="font-family:${SANS};font-size:15px;color:${C.cream};padding-top:3px;"><span style="color:#4ADE80;">&#9679;</span>&nbsp;${e(opts.status)}</div></td>
          </tr></table>
        </td></tr>
        <tr><td style="padding:0 14px;"><div style="border-top:2px dashed #3A352D;height:0;line-height:0;font-size:0;">&nbsp;</div></td></tr>
        <tr><td style="padding:16px 22px 20px;">
          ${label("Tracking ID")}
          <div style="font-family:${MONO};font-size:26px;line-height:1.2;letter-spacing:2px;color:${C.gold};padding-top:4px;word-break:break-all;">${e(opts.trackingId)}</div>
        </td></tr>
      </table>
    </td></tr></table>`;
}

/** Quiet key/value rows with hairline separators – for "what changed" and status lines. */
export function factRows(rows: { label: string; value: string; strong?: boolean }[]): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:6px 0 22px;">${rows
    .map(
      (r, i) => `<tr>
      <td class="line mute" valign="top" style="padding:12px 0;${i ? `border-top:1px solid ${C.line};` : ""}font-family:${SANS};font-size:13px;color:${C.mute};width:38%;">${e(r.label)}</td>
      <td class="line ink" valign="top" style="padding:12px 0;${i ? `border-top:1px solid ${C.line};` : ""}font-family:${r.strong ? SERIF : SANS};font-size:${r.strong ? 19 : 15}px;line-height:1.4;color:${C.ink};">${e(r.value)}</td>
    </tr>`
    )
    .join("")}</table>`;
}

/** Highlighted change: a gold rule + large serif statement. Not a boxed card. */
export function callout(label: string, headline: string, detail?: string): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:8px 0 22px;"><tr>
    <td width="4" style="background:${C.gold};font-size:0;line-height:0;">&nbsp;</td>
    <td style="padding:2px 0 2px 18px;">
      <div style="font-family:${SANS};font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${C.goldDeep};">${e(label)}</div>
      <div class="ink" style="font-family:${SERIF};font-size:28px;line-height:1.15;color:${C.ink};padding-top:6px;">${e(headline)}</div>
      ${detail ? `<div class="mute" style="font-family:${SANS};font-size:14px;line-height:1.55;color:${C.mute};padding-top:8px;">${detail}</div>` : ""}
    </td></tr></table>`;
}

/** The six-digit code. Generous tracking, nothing else competes with it. */
export function verificationCode(code: string): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:8px 0 20px;"><tr>
    <td class="code-box" align="center" bgcolor="${C.cream}" style="background:${C.cream};border:1px solid ${C.line};border-radius:14px;padding:22px 12px;">
      <div class="code ink" style="font-family:${MONO};font-size:44px;line-height:1;font-weight:700;letter-spacing:14px;padding-left:14px;color:${C.ink};">${e(code)}</div>
    </td></tr></table>`;
}

/** Editorial block: kicker, large serif title, body – used for announcements. */
export function editorial(opts: { kicker: string; title: string; bodyHtml: string }): string {
  return `<div style="font-family:${SANS};font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${C.red};padding-bottom:8px;">${e(opts.kicker)}</div>
    <h2 class="ink" style="margin:0 0 16px;font-family:${SERIF};font-weight:400;font-size:32px;line-height:1.12;letter-spacing:-.4px;color:${C.ink};">${e(opts.title)}</h2>
    <div class="ink" style="font-family:${SANS};font-size:16px;line-height:1.7;color:#2A2622;">${opts.bodyHtml}</div>`;
}

/** Resource thumbnail built from HTML so it holds up without images. */
export function resourceThumb(opts: { title: string; kind: string }): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:6px 0 20px;"><tr>
    <td bgcolor="${C.ink}" style="background:${C.ink};border-radius:14px;padding:26px 24px 22px;">
      <div style="font-family:${SANS};font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${C.gold};">${e(opts.kind)}</div>
      <div style="font-family:${SERIF};font-size:26px;line-height:1.15;color:${C.cream};padding:10px 0 18px;">${e(opts.title)}</div>
      ${flagStripe(42, 4)}
    </td></tr></table>`;
}

export function signature(opts: { line?: string; name?: string } = {}): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:30px;"><tr><td>
    ${flagStripe(30, 3)}
    <p class="ink" style="margin:14px 0 0;font-family:${SERIF};font-style:italic;font-size:19px;line-height:1.4;color:${C.ink};">${e(opts.line ?? "Here’s to your next chapter.")}</p>
    <p class="ink" style="margin:4px 0 0;font-family:${SERIF};font-size:19px;color:${C.ink};">${e(opts.name ?? "Team Idrees")}</p>
  </td></tr></table>`;
}

export function footer(opts: { note: string; unsubscribeUrl?: string; unsubscribeLabel?: string }): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:34px;"><tr><td class="line" style="border-top:1px solid ${C.line};padding:18px 0 34px;font-family:${SANS};font-size:12px;line-height:1.6;color:${C.mute};">
    <span class="mute">${e(opts.note)}</span>
    ${opts.unsubscribeUrl ? `<br /><a href="${e(opts.unsubscribeUrl)}" class="mute" style="color:${C.mute};text-decoration:underline;">${e(opts.unsubscribeLabel ?? "Unsubscribe from updates")}</a>` : ""}
    <br /><span class="mute">Visa Tracker by Idrees &middot; a community-run visa tracker, not affiliated with any embassy.</span>
  </td></tr></table>`;
}

/** Compact footer for security / admin mail. */
export function securityFooter(note: string): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:26px;"><tr><td class="line mute" style="border-top:1px solid ${C.line};padding:16px 0 30px;font-family:${SANS};font-size:12px;line-height:1.6;color:${C.mute};">${e(note)}</td></tr></table>`;
}

/** A light, lightweight top for security mail: wordmark only, no hero. */
export function quietTop(): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td>${brandHeader({ onDark: false, width: 480 })}${spacer(10)}</td></tr></table>`;
}
