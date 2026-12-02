import { collectUrls, type EmailDoc } from "./blocks";
import { missingVariables, SAMPLE_RECIPIENT } from "./personalize";
import { renderEmailHtml, renderEmailText } from "./render";

export type PreflightIssue = {
  level: "error" | "warning" | "info";
  code: string;
  message: string;
  blockId?: string;
};

export type PreflightInput = {
  doc: EmailDoc;
  subject: string;
  previewText?: string | null;
  sender: { fromEmail: string; verified: boolean; active: boolean } | null;
  eligibleRecipients: number;
  maxRecipients: number;
  /** Optional: result of fetching each URL (done server-side by `checkUrls`). */
  urlChecks?: { url: string; kind: "link" | "image"; ok: boolean; blockId: string }[];
  dns?: { spf: boolean; dmarc: boolean; dkim: boolean | null } | null;
  smtpConfigured: boolean;
  scheduledAt?: Date | null;
  /** Number of eligible recipients whose personalisation values are missing and have no fallback. */
  missingPersonalization?: number;
};

const GMAIL_CLIP_BYTES = 102_000;

/** Static + configuration checks run before a campaign can be sent. These reduce common problems; they cannot guarantee inbox placement. */
export function runPreflight(input: PreflightInput): PreflightIssue[] {
  const issues: PreflightIssue[] = [];
  const add = (level: PreflightIssue["level"], code: string, message: string, blockId?: string) => issues.push({ level, code, message, blockId });
  const { doc } = input;

  if (!input.smtpConfigured) add("error", "smtp_missing", "No SMTP credentials are configured for broadcasts.");
  if (!input.sender) add("error", "sender_missing", "Choose a sender identity.");
  else {
    if (!input.sender.active) add("error", "sender_inactive", "The selected sender identity is disabled.");
    if (!input.sender.verified) add("error", "sender_unverified", `${input.sender.fromEmail} is not verified. Verify the sender in Email settings first.`);
  }

  const subject = input.subject.trim();
  if (!subject) add("error", "subject_missing", "The subject line is empty.");
  else {
    if (subject.length > 78) add("warning", "subject_long", "The subject is longer than 78 characters and may be cut off on phones.");
    if (/[\r\n]/.test(input.subject)) add("error", "subject_newline", "The subject contains line breaks.");
    if (/^(re|fwd?):/i.test(subject)) add("error", "subject_fake_reply", "Subjects must not begin with Re: or Fwd:. That is misleading.");
    if (/(!{2,}|\$\$|100% free|act now|urgent!!)/i.test(subject)) add("warning", "subject_spammy", "The subject contains patterns often associated with spam.");
    if (subject.length > 6 && subject === subject.toUpperCase() && /[A-Z]/.test(subject)) add("warning", "subject_caps", "The subject is all capitals.");
  }
  if (!input.previewText?.trim()) add("info", "preview_missing", "Add preview text so inboxes show a useful snippet next to the subject.");

  if (!doc.blocks.some((b) => b.type !== "footer" && b.type !== "spacer" && b.type !== "divider")) add("error", "empty_content", "The email has no content.");
  if (!doc.blocks.some((b) => b.type === "footer")) add("info", "footer_auto", "A subscription footer with unsubscribe links will be added automatically.");

  const ctx = {
    recipient: SAMPLE_RECIPIENT, previewText: input.previewText || "", unsubscribeUrl: "https://example.com/unsubscribe/x", preferencesUrl: "https://example.com/preferences/x", siteUrl: "https://example.com",
  };
  const html = renderEmailHtml(doc, ctx);
  const text = renderEmailText(doc, ctx);
  const bytes = Buffer.byteLength(html, "utf8");
  if (bytes > GMAIL_CLIP_BYTES) add("error", "too_large", `The HTML is ${Math.round(bytes / 1024)} KB. Gmail clips messages above about 102 KB, which hides the unsubscribe link. Shorten the email.`);
  else if (bytes > 80_000) add("warning", "large", `The HTML is ${Math.round(bytes / 1024)} KB and close to Gmail's clipping limit.`);
  if (text.replace(/Unsubscribe:[\s\S]*$/, "").trim().length < 20) add("warning", "text_thin", "The plain-text version is almost empty.");

  const imgs = doc.blocks.filter((b) => ["image", "imageCaption"].includes(b.type));
  for (const b of imgs) {
    if (!b.props.src) add("error", "image_missing", "An image block has no image.", b.id);
    else if (!b.props.alt?.trim()) add("warning", "image_alt", "An image has no alt text, which matters when images are blocked.", b.id);
    if (b.props.src && !/^https:\/\//i.test(b.props.src)) add("error", "image_http", "Images must use HTTPS.", b.id);
  }
  if (imgs.length > 6) add("warning", "many_images", "Many images can push messages toward Promotions or spam.");

  for (const b of doc.blocks) {
    if (["button", "link", "download"].includes(b.type) && !b.props.href) add("error", "link_missing", `A ${b.type} has no link destination.`, b.id);
    if (["button", "link", "download"].includes(b.type) && b.props.href === "https://") add("error", "link_placeholder", `A ${b.type} still has the placeholder link.`, b.id);
    if (b.type === "button" && b.style.background && b.style.color && contrast(b.style.background, b.style.color) < 3) add("warning", "button_contrast", "A button has low text contrast.", b.id);
  }
  const links = collectUrls(doc).filter((u) => u.kind === "link");
  if (links.length > 12) add("warning", "many_links", `The email has ${links.length} links. A high link count can hurt deliverability.`);
  if (links.some((l) => /^http:\/\//i.test(l.url))) add("warning", "link_http", "Some links use http:// instead of https://.");
  if (links.some((l) => /(bit\.ly|tinyurl\.com|t\.co|goo\.gl)\//i.test(l.url))) add("warning", "link_shortener", "Link shorteners can trigger spam filters. Use your own domain.");

  for (const c of input.urlChecks ?? []) if (!c.ok) add(c.kind === "image" ? "error" : "warning", c.kind === "image" ? "image_unreachable" : "link_unreachable", `${c.url} did not respond successfully.`, c.blockId);

  if (input.eligibleRecipients === 0) add("error", "no_recipients", "There are no eligible recipients after removing duplicates, suppressed and unconsented addresses.");
  if (input.eligibleRecipients > input.maxRecipients) add("error", "too_many", `${input.eligibleRecipients.toLocaleString("en-US")} recipients exceeds the campaign limit of ${input.maxRecipients.toLocaleString("en-US")}.`);
  if (input.missingPersonalization && input.missingPersonalization > 0) add("warning", "missing_vars", `${input.missingPersonalization.toLocaleString("en-US")} recipients are missing a value used in the email and have no fallback.`);

  if (input.dns) {
    if (!input.dns.spf) add("warning", "spf", "No SPF record was found for the sender domain.");
    if (!input.dns.dmarc) add("warning", "dmarc", "No DMARC record was found for the sender domain. Bulk senders to Gmail need one.");
    if (input.dns.dkim === false) add("warning", "dkim", "The configured DKIM selector did not resolve.");
  } else add("info", "dns_unchecked", "Sender DNS (SPF, DKIM, DMARC) has not been checked.");

  add("info", "no_guarantee", "These checks reduce common problems. They can not guarantee inbox placement, and Gmail may still file promotional mail under Promotions.");
  return issues;
}

export function hasBlockingErrors(issues: PreflightIssue[]): boolean {
  return issues.some((i) => i.level === "error");
}

export function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

export function countMissingForDoc(doc: EmailDoc, subject: string, sample: { name?: string | null; university?: string | null; intake?: string | null; embassy?: string | null; applicationStatus?: string | null }): string[] {
  const text = JSON.stringify(doc.blocks.map((b) => b.props)) + " " + subject;
  return missingVariables(text, sample);
}
