import test from "node:test";
import assert from "node:assert/strict";
import { createBlock, sanitizeDoc, sanitizeHtml, safeUrl, collectUrls, emptyDoc } from "../lib/broadcast/blocks";
import { personalize, missingVariables, firstNameOf } from "../lib/broadcast/personalize";
import { renderEmailHtml, renderEmailText } from "../lib/broadcast/render";
import { markdownToBlocks, textToBlocks } from "../lib/broadcast/markdown";
import { SYSTEM_TEMPLATES, TEMPLATE_CATEGORIES } from "../lib/broadcast/templates";
import { runPreflight, hasBlockingErrors } from "../lib/broadcast/preflight";
import { headerSafe } from "../lib/broadcast/message";
import { zonedToUtc } from "../components/admin/email/shared";

const ctx = (name: string | null = "Ahmed Khan") => ({
  recipient: { email: "a@example.com", name, university: "TU Munich" },
  previewText: "Preview line",
  unsubscribeUrl: "https://site.test/email/unsubscribe/tok",
  preferencesUrl: "https://site.test/email/preferences/tok",
  siteUrl: "https://site.test",
});

test("sanitizeHtml removes scripts, event handlers, styles and unsafe links", () => {
  const dirty = `<p onclick="x()">Hi <script>alert(1)</script><a href="javascript:alert(1)">bad</a> <a href="https://ok.test/a?b=1&c=2" onmouseover="x">ok</a><img src=x onerror=alert(1)><iframe src="//evil"></iframe><style>p{}</style></p>`;
  const clean = sanitizeHtml(dirty);
  assert.doesNotMatch(clean, /script|onclick|onmouseover|onerror|javascript:|iframe|<img|<style/i);
  assert.match(clean, /<a href="https:\/\/ok\.test\/a\?b=1&amp;c=2">ok<\/a>/);
});

test("safeUrl accepts https/mailto/tel and rejects javascript:, data: and credentials", () => {
  assert.ok(safeUrl("https://example.com/x"));
  assert.ok(safeUrl("mailto:a@b.co"));
  assert.equal(safeUrl("javascript:alert(1)"), "");
  assert.equal(safeUrl("data:text/html,<script>"), "");
  assert.equal(safeUrl("https://user:pw@example.com"), "");
  assert.equal(safeUrl("//example.com"), "");
});

test("sanitizeDoc drops unknown block types and sanitises props", () => {
  const doc = sanitizeDoc({ blocks: [{ type: "script", props: {} }, { type: "richtext", props: { html: "<p>x<script>1</script></p>" } }, { type: "button", props: { label: "Go", href: "javascript:1" }, style: { background: "red; position:fixed" } }] });
  assert.equal(doc.blocks.length, 2);
  assert.doesNotMatch(JSON.stringify(doc), /script/);
  assert.equal(doc.blocks[1].props.href, "");
  assert.equal(doc.blocks[1].style.background, undefined);
});

test("personalisation falls back safely and escapes values", () => {
  assert.equal(personalize("Hey {{firstName|there}}!", { name: "Ahmed Khan" }, false), "Hey Ahmed!");
  assert.equal(personalize("Hey {{firstName|there}}!", { name: null }, false), "Hey there!");
  assert.equal(personalize("Hey {{firstName}}!", { name: "" }, false), "Hey there!");
  assert.equal(personalize("{{university|your university}}", {}, false), "your university");
  assert.equal(personalize("{{firstName}}", { name: "<img src=x onerror=1>" }, true).includes("<"), false);
  assert.equal(firstNameOf("  Ahmed   Khan "), "Ahmed");
  assert.deepEqual(missingVariables("{{university}} {{intake|n/a}}", {}), ["university"]);
});

test("rendered email is table based, responsive, escapes recipient data and always has unsubscribe links", () => {
  const doc = emptyDoc();
  doc.blocks = [createBlock("heading", { props: { text: "Hello {{firstName|there}}" } }), createBlock("button", { props: { label: "Go", href: "https://example.com" } })]; // no footer on purpose
  const html = renderEmailHtml(doc, ctx("<b>Evil</b> Name"));
  assert.match(html, /<table role="presentation"/);
  assert.match(html, /max-width:100%/);
  assert.match(html, /@media only screen and \(max-width:620px\)/);
  assert.match(html, /prefers-color-scheme: dark/);
  assert.doesNotMatch(html, /<script|onerror|<b>Evil/);
  assert.match(html, /https:\/\/site\.test\/email\/unsubscribe\/tok/);
  assert.match(html, /Preview line/);
  assert.match(html, /width="600"/);
});

test("images carry explicit width, alt text and responsive sizing without distortion", () => {
  const doc = emptyDoc();
  doc.blocks = [createBlock("image", { props: { src: "https://cdn.test/a.jpg", alt: "Campus", ratio: 0.5, fit: "contain" } })];
  const html = renderEmailHtml(doc, ctx());
  assert.match(html, /<img src="https:\/\/cdn\.test\/a\.jpg" alt="Campus" width="536"/);
  assert.match(html, /height:auto/);
});

test("plain-text version is meaningful and includes links and unsubscribe", () => {
  const t = SYSTEM_TEMPLATES.find((x) => x.key === "personal-letter")!;
  const text = renderEmailText(t.doc, ctx("Ahmed Khan"));
  assert.match(text, /AHMED, A QUICK NOTE FROM ME/);
  assert.match(text, /Unsubscribe: https:\/\/site\.test\/email\/unsubscribe\/tok/);
  assert.doesNotMatch(text, /<[a-z]+>/);
});

test("click tracking wraps outbound links but never the unsubscribe link", () => {
  const doc = emptyDoc();
  doc.blocks = [createBlock("button", { props: { label: "Go", href: "https://example.com/x" } }), createBlock("footer")];
  const html = renderEmailHtml(doc, { ...ctx(), wrapLink: (u) => `https://site.test/c/${encodeURIComponent(u)}` });
  assert.match(html, /https:\/\/site\.test\/c\/https%3A%2F%2Fexample\.com%2Fx/);
  assert.match(html, /href="https:\/\/site\.test\/email\/unsubscribe\/tok"/);
});

test("at least eight distinct templates cover every requested category and survive sanitising", () => {
  assert.ok(SYSTEM_TEMPLATES.length >= 8);
  assert.equal(new Set(SYSTEM_TEMPLATES.map((t) => t.key)).size, SYSTEM_TEMPLATES.length);
  for (const c of TEMPLATE_CATEGORIES) assert.ok(SYSTEM_TEMPLATES.some((t) => t.category === c), `category ${c}`);
  for (const t of SYSTEM_TEMPLATES) {
    assert.deepEqual(sanitizeDoc(t.doc).blocks.map((b) => b.type), t.doc.blocks.map((b) => b.type), t.key);
    assert.ok(t.doc.blocks.some((b) => b.type === "footer"), `${t.key} has footer`);
    assert.ok(renderEmailHtml(t.doc, ctx()).length > 500);
  }
});

test("markdown converts to editable blocks and neutralises raw html", () => {
  const blocks = markdownToBlocks("# Title\n\nHello **bold** and [a link](https://example.com) <script>alert(1)</script>\n\n- one\n- two\n\n1. first\n\n---\n\n![alt](https://cdn.test/i.png)\n\n> quoted");
  assert.deepEqual(blocks.map((b) => b.type), ["heading", "richtext", "list", "list", "divider", "image", "announcement"]);
  assert.equal(blocks[2].props.ordered, false);
  assert.equal(blocks[3].props.ordered, true);
  assert.doesNotMatch(JSON.stringify(blocks), /<script/);
  assert.equal(markdownToBlocks("[x](javascript:alert(1))")[0].props.html.includes("javascript"), false);
});

test("text import produces paragraph blocks", () => {
  const blocks = textToBlocks("First para\nsecond line\n\nSecond <b>para</b>");
  assert.equal(blocks.length, 2);
  assert.match(blocks[0].props.html, /First para<br>second line/);
  assert.doesNotMatch(blocks[1].props.html, /<b>/);
});

test("header values can not carry line breaks (header injection)", () => {
  assert.equal(headerSafe("Hello\r\nBcc: victim@example.com"), "Hello Bcc: victim@example.com");
  const dirty = ["a", "b", "c", String.fromCharCode(0x2028), "d"].join(String.fromCharCode(10, 13));
  const out = headerSafe(dirty);
  assert.equal(out.includes(String.fromCharCode(10)) || out.includes(String.fromCharCode(13)), false);
  assert.equal(headerSafe(dirty).includes(String.fromCharCode(0x2028)), false);
});

test("preflight blocks empty subjects, fake replies, placeholder links, unverified senders and zero recipients", () => {
  const doc = emptyDoc();
  doc.blocks = [createBlock("button"), createBlock("footer")];
  const issues = runPreflight({ doc, subject: "Re: your order", sender: { fromEmail: "a@x.test", verified: false, active: true }, eligibleRecipients: 0, maxRecipients: 100, smtpConfigured: true });
  const codes = issues.map((i) => i.code);
  for (const c of ["subject_fake_reply", "link_placeholder", "sender_unverified", "no_recipients"]) assert.ok(codes.includes(c), c);
  assert.ok(hasBlockingErrors(issues));
  assert.ok(codes.includes("no_guarantee"));
  const none = runPreflight({ doc, subject: "", sender: null, eligibleRecipients: 5, maxRecipients: 100, smtpConfigured: false });
  assert.ok(none.some((i) => i.code === "subject_missing") && none.some((i) => i.code === "sender_missing") && none.some((i) => i.code === "smtp_missing"));
});

test("preflight passes a clean campaign without blocking errors", () => {
  const doc = emptyDoc();
  doc.blocks = [createBlock("heading", { props: { text: "Hello", level: 1 } }), createBlock("richtext", { props: { html: "<p>This is a clear message with enough words to be useful.</p>" } }), createBlock("button", { props: { label: "Open", href: "https://example.com/page" } }), createBlock("footer")];
  const issues = runPreflight({ doc, subject: "A clear subject", previewText: "Preview", sender: { fromEmail: "a@x.test", verified: true, active: true }, eligibleRecipients: 10, maxRecipients: 100, smtpConfigured: true, dns: { spf: true, dmarc: true, dkim: true } });
  assert.equal(hasBlockingErrors(issues), false);
});

test("collectUrls finds links and images including rich-text anchors", () => {
  const doc = emptyDoc();
  doc.blocks = [createBlock("richtext", { props: { html: '<p><a href="https://a.test/x?y=1&amp;z=2">x</a></p>' } }), createBlock("image", { props: { src: "https://cdn.test/i.png", alt: "" } })];
  const urls = collectUrls(sanitizeDoc(doc));
  assert.ok(urls.some((u) => u.kind === "link" && u.url === "https://a.test/x?y=1&z=2"));
  assert.ok(urls.some((u) => u.kind === "image"));
});

test("zonedToUtc converts wall-clock time in a zone to the correct UTC instant", () => {
  assert.equal(zonedToUtc("2026-03-01T09:00", "Asia/Karachi")!.toISOString(), "2026-03-01T04:00:00.000Z");
  assert.equal(zonedToUtc("2026-07-01T09:00", "Europe/Berlin")!.toISOString(), "2026-07-01T07:00:00.000Z"); // DST
  assert.equal(zonedToUtc("2026-01-15T09:00", "Europe/Berlin")!.toISOString(), "2026-01-15T08:00:00.000Z");
  assert.equal(zonedToUtc("bad", "UTC"), null);
});
