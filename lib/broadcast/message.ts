import { sanitizeDoc, type EmailDoc } from "./blocks";
import { oneClickUrlFor, preferencesUrlFor, signClick, siteUrl, unsubscribeUrlFor } from "./config";
import { personalize, type RecipientVars } from "./personalize";
import { renderEmailHtml, renderEmailText } from "./render";
import type { OutboundMessage } from "./transport";

export type FrozenSender = { fromName: string; fromEmail: string; replyTo?: string | null };

/** Strips CR/LF and control characters so no value can ever inject extra headers. */
const CONTROL_CHARS = new RegExp("[\u0000-\u001f\u007f\u2028\u2029]+", "g");
export function headerSafe(v: string, max = 300): string {
  return v.replace(CONTROL_CHARS, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

export function recipientVarsFrom(r: { email: string; name?: string | null; fields?: unknown }): RecipientVars {
  const f = (r.fields && typeof r.fields === "object" ? r.fields : {}) as Record<string, string>;
  return { email: r.email, name: r.name, university: f.university, intake: f.intake, embassy: f.embassy, applicationStatus: f.status };
}

export type MessageInput = {
  campaignId: string;
  recipientId: string;
  subject: string;
  previewText?: string | null;
  content: unknown;
  sender: FrozenSender;
  recipient: { email: string; name?: string | null; fields?: unknown };
  subscriptionToken: string;
  trackClicks: boolean;
};

/** Builds one individualised message (HTML + text + RFC 8058 headers) for exactly one recipient. */
export function buildCampaignMessage(i: MessageInput): OutboundMessage {
  const doc: EmailDoc = sanitizeDoc(i.content);
  const vars = recipientVarsFrom(i.recipient);
  const unsubscribeUrl = unsubscribeUrlFor(i.subscriptionToken);
  const ctx = {
    recipient: vars,
    previewText: i.previewText || "",
    unsubscribeUrl,
    preferencesUrl: preferencesUrlFor(i.subscriptionToken),
    siteUrl: siteUrl(),
    wrapLink: i.trackClicks ? (u: string) => `${siteUrl()}/api/email/public/click/${signClick(i.recipientId, u)}` : undefined,
  };
  const mailto = process.env.BROADCAST_UNSUBSCRIBE_MAILTO?.trim();
  return {
    fromName: headerSafe(i.sender.fromName, 120),
    fromEmail: i.sender.fromEmail,
    replyTo: i.sender.replyTo || null,
    to: i.recipient.email,
    subject: headerSafe(personalize(i.subject, vars, false), 200),
    html: renderEmailHtml(doc, ctx),
    text: renderEmailText(doc, ctx),
    headers: {
      "List-Unsubscribe": `<${oneClickUrlFor(i.subscriptionToken)}>${mailto ? `, <mailto:${mailto}?subject=unsubscribe>` : ""}`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      "Feedback-ID": `${i.campaignId}:broadcast:visatracker:marketing`,
    },
  };
}
