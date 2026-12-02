import {
  C,
  MONO,
  SANS,
  escapeHtml as e,
  factRows,
  getSiteUrl,
  hero,
  primaryButton,
  secondaryLink,
  securityFooter,
  shell,
  spacer,
} from "@/lib/email/design";
import { CONTACT_CATEGORY_LABELS } from "./constants";

export type ContactEmailInput = {
  id: string;
  name: string;
  email: string;
  category: string;
  subject: string;
  message: string;
  createdAt: Date;
};

export type ContactEmail = { subject: string; html: string; text: string; replyTo: string };

const stamp = (d: Date) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeStyle: "short", timeZone: "UTC" }).format(d) + " UTC";

/** Strip anything that could break out of a header value (defence in depth: the schema already collapses whitespace). */
const headerSafe = (v: string) => v.replace(/[\r\n\u0000-\u001F\u007F]+/g, " ").trim();

/**
 * Admin notification for a new inquiry. Table-based HTML with inline styles (Gmail / Outlook / Apple Mail safe),
 * built from the shared email design system so it matches the rest of the platform's mail.
 */
export function contactNotificationEmail(m: ContactEmailInput): ContactEmail {
  const site = getSiteUrl();
  const category = CONTACT_CATEGORY_LABELS[m.category] ?? m.category;
  const adminUrl = `${site}/admin/messages?open=${encodeURIComponent(m.id)}`;
  const replyHref = `mailto:${encodeURIComponent(m.email).replace(/%40/g, "@")}?subject=${encodeURIComponent(`Re: ${m.subject}`)}`;

  const body = `
    ${spacer(8)}
    ${factRows([
      { label: "From", value: m.name, strong: true },
      { label: "Email", value: m.email },
      { label: "Category", value: category },
      { label: "Subject", value: m.subject },
      { label: "Received", value: stamp(m.createdAt) },
    ])}
    <div style="font-family:${SANS};font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${C.mute};padding:4px 0 8px;" class="mute">Message</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px;"><tr>
      <td width="4" style="background:${C.gold};font-size:0;line-height:0;">&nbsp;</td>
      <td class="ink" style="padding:2px 0 2px 18px;font-family:${SANS};font-size:16px;line-height:1.7;color:#2A2622;white-space:pre-wrap;word-wrap:break-word;">${e(m.message)}</td>
    </tr></table>
    ${primaryButton("View in admin", adminUrl)}
    ${secondaryLink(`Reply to ${m.name}`, replyHref)}
    <p class="mute" style="margin:18px 0 0;font-family:${MONO};font-size:11px;color:${C.mute};">Hitting reply in your mail app also writes to ${e(m.email)}.</p>
  `;

  const subject = headerSafe(`New inquiry · ${category}: ${m.subject}`).slice(0, 150);
  const html = shell({
    title: "New inquiry",
    preheader: `${m.name}: ${m.subject}`,
    top: hero({ eyebrow: "New inquiry", headline: e(m.subject), sub: `${e(m.name)} wrote in about ${e(category.toLowerCase())}.`, dark: true }),
    body,
    footer: securityFooter(
      `This message was sent through the contact form on the Study in Germany landing page. It is also stored in Messages & Feedback in the admin dashboard.`
    ),
  });

  const text = [
    "NEW INQUIRY",
    "",
    `From:     ${m.name}`,
    `Email:    ${m.email}`,
    `Category: ${category}`,
    `Subject:  ${m.subject}`,
    `Received: ${stamp(m.createdAt)}`,
    "",
    m.message,
    "",
    `View in admin: ${adminUrl}`,
    `Reply: ${m.email}`,
  ].join("\n");

  // Name is sanitised and quoted; the address was validated by the submit schema.
  const safeName = headerSafe(m.name).replace(/["\\<>]/g, "");
  return { subject, html, text, replyTo: `"${safeName}" <${m.email}>` };
}
