import { test } from "node:test";
import assert from "node:assert/strict";
import { contactSubmitSchema, contactFingerprintSource } from "../lib/contact/validation";
import { buildWhatsAppMessage, buildWhatsAppUrl, normalizeWhatsAppNumber } from "../lib/contact/whatsapp";
import { contactNotificationEmail } from "../lib/contact/email";
import { whatsappSupport } from "../lib/whatsapp";
import { CONTACT_CATEGORIES } from "../lib/contact/constants";

const base = {
  name: "Aisha Khan",
  email: "Aisha@Example.com ",
  category: "VISA_TRACKER",
  subject: "Appointment question",
  message: "Hello, I would like to know how the queue estimate is calculated.",
  idempotencyKey: "abcdefghijklmnop1234",
  startedAt: Date.now() - 10_000,
};

test("contact schema accepts a valid message and normalises it", () => {
  const r = contactSubmitSchema.safeParse(base);
  assert.equal(r.success, true);
  if (r.success) assert.equal(r.data.email, "aisha@example.com");
});

test("contact schema rejects bad email, unknown category and short or long fields", () => {
  assert.equal(contactSubmitSchema.safeParse({ ...base, email: "not-an-email" }).success, false);
  assert.equal(contactSubmitSchema.safeParse({ ...base, email: "a b@example.com" }).success, false);
  assert.equal(contactSubmitSchema.safeParse({ ...base, category: "ADMIN" }).success, false);
  assert.equal(contactSubmitSchema.safeParse({ ...base, message: "short" }).success, false);
  assert.equal(contactSubmitSchema.safeParse({ ...base, message: "x".repeat(2001) }).success, false);
  assert.equal(contactSubmitSchema.safeParse({ ...base, subject: "x".repeat(121) }).success, false);
  assert.equal(contactSubmitSchema.safeParse({ ...base, name: "A" }).success, false);
});

test("single-line fields cannot carry header-injection characters", () => {
  const CR = String.fromCharCode(13);
  const LF = String.fromCharCode(10);
  const r = contactSubmitSchema.safeParse({
    ...base,
    name: `Eve${CR}${LF}Bcc: attacker@evil.test`,
    subject: `Hi${LF}Bcc: attacker@evil.test`,
  });
  assert.equal(r.success, true);
  if (r.success) {
    assert.ok(!/[\r\n]/.test(r.data.name));
    assert.ok(!/[\r\n]/.test(r.data.subject));
  }
  // An address with an embedded newline is refused outright.
  assert.equal(contactSubmitSchema.safeParse({ ...base, email: `a@example.com${LF}Bcc: x@y.test` }).success, false);
});

test("same email and words fingerprint identically regardless of case and spacing", () => {
  assert.equal(
    contactFingerprintSource("A@B.com", "Hello   World  today, friends"),
    contactFingerprintSource(" a@b.com ", "hello world today, friends")
  );
});

test("every category value in the form is accepted by the schema", () => {
  for (const c of CONTACT_CATEGORIES) assert.equal(contactSubmitSchema.safeParse({ ...base, category: c.value }).success, true, c.value);
});

test("WhatsApp number is digits only and the URL uses the configured admin number", () => {
  assert.equal(normalizeWhatsAppNumber("+92 348-6587556"), "923486587556");
  const url = buildWhatsAppUrl({ name: "Aisha", category: "GERMAN_CLASSES", subject: "A1 batch", message: "When does it start?" });
  assert.ok(url.startsWith(`https://wa.me/${whatsappSupport.phone}?text=`));
  assert.ok(!url.includes("+"), "no plus sign in the number");
});

test("WhatsApp message is composed from the form and survives encoding", () => {
  const f = { name: "Aisha Khan", category: "ACCOMMODATION", subject: "Rooms in Berlin & Bonn", message: "Line one\nLine two — ünï" };
  const text = buildWhatsAppMessage(f);
  assert.match(text, /^Hello! I'm contacting you through Study in Germany by Idrees\./);
  assert.match(text, /Name: Aisha Khan/);
  assert.match(text, /Category: Accommodation/);
  assert.match(text, /Subject: Rooms in Berlin & Bonn/);
  assert.match(text, /Message:\nLine one\nLine two/);
  const url = buildWhatsAppUrl(f, "+92 348 6587556");
  const decoded = decodeURIComponent(url.split("?text=")[1]);
  assert.equal(decoded, text);
});

test("admin notification email escapes user content and sets a safe Reply-To", () => {
  const mail = contactNotificationEmail({
    id: "abc123",
    name: 'Eve "<script>alert(1)</script>"',
    email: "eve@example.com",
    category: "TECHNICAL",
    subject: "<b>Broken</b> page",
    message: "<img src=x onerror=alert(1)> please help",
    createdAt: new Date("2026-12-01T10:00:00Z"),
  });
  assert.ok(!mail.html.includes("<script>"), "script tag must be escaped");
  assert.ok(!mail.html.includes("<img src=x"), "raw HTML in message must be escaped");
  assert.ok(mail.html.includes("&lt;img src=x"));
  assert.match(mail.html, /\/admin\/messages\?open=abc123/);
  assert.match(mail.html, /Technical issue/);
  assert.ok(!/[\r\n]/.test(mail.subject));
  assert.ok(mail.replyTo.endsWith("<eve@example.com>"));
  assert.ok(!/[<>\\]/.test(mail.replyTo.replace(/<eve@example\.com>$/, "")), "display name carries no angle brackets");
  assert.match(mail.text, /From:\s+Eve/);
});
