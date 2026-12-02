import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cleanReviewText,
  contentFingerprintSource,
  isVerbatim,
  reviewSubmitSchema,
  screenReviewContent,
} from "../lib/german/validation";
import {
  getTeachers,
  quoteOf,
  TEACHER_PROFILES,
  TEACHER_REVIEWS,
  type TeacherReview,
} from "../components/landing/config/teacher-stories";

const NL = String.fromCharCode(10);
const CR = String.fromCharCode(13);

test("cleanReviewText normalises newlines, strips control chars and collapses blank runs", () => {
  const input = `  a${CR}${NL}b  ${NL}${NL}${NL}${NL}c${String.fromCharCode(0)}d  `;
  assert.equal(cleanReviewText(input), `a${NL}b${NL}${NL}cd`);
});

test("screenReviewContent refuses links and flags emails/phones", () => {
  assert.equal(screenReviewContent("see https://spam.example now").ok, false);
  const r = screenReviewContent("write to me a@b.com or 0300 1234567");
  assert.ok(r.ok && r.flags.length === 2);
  const clean = screenReviewContent("A lovely teacher.");
  assert.ok(clean.ok && clean.flags.length === 0);
});

test("isVerbatim only accepts text present in the original", () => {
  const c = `You explain${NL}difficult German.  Thanks.`;
  assert.equal(isVerbatim(c, "explain difficult German."), true);
  assert.equal(isVerbatim(c, "explains difficult German"), false);
  assert.equal(isVerbatim(c, "   "), false);
});

test("reviewSubmitSchema validates and cleans public submissions", () => {
  const base = {
    teacherSlug: "saad-hamayun-butt",
    idempotencyKey: "k".repeat(24),
    content: "x".repeat(60),
    startedAt: Date.now() - 10_000,
  };
  const ok = reviewSubmitSchema.safeParse({ ...base, name: "  Ada   L ", courseLevel: " A1 " });
  assert.ok(ok.success);
  if (ok.success) {
    assert.equal(ok.data.name, "Ada L");
    assert.equal(ok.data.courseLevel, "A1");
  }
  assert.ok(reviewSubmitSchema.safeParse(base).success); // name is optional
  assert.equal(reviewSubmitSchema.safeParse({ ...base, content: "short" }).success, false);
  assert.equal(reviewSubmitSchema.safeParse({ ...base, content: "x".repeat(4001) }).success, false);
  assert.equal(reviewSubmitSchema.safeParse({ ...base, teacherSlug: "Bad Slug!" }).success, false);
  assert.equal(reviewSubmitSchema.safeParse({ ...base, name: "n".repeat(61) }).success, false);
  assert.equal(reviewSubmitSchema.safeParse({ ...base, idempotencyKey: "bad key!!!!!!!!!!!!!" }).success, false);
  assert.equal(reviewSubmitSchema.safeParse({ ...base, startedAt: undefined }).success, false);
});

test("content fingerprint ignores case, spacing and control characters", () => {
  const a = contentFingerprintSource(`  Great   teacher!${NL}${NL}${NL}Thanks.${String.fromCharCode(0)} `);
  const b = contentFingerprintSource(`great teacher! thanks.`);
  assert.equal(a, b);
  assert.notEqual(a, contentFingerprintSource("great teacher! thanks!"));
});

test("getTeachers drops unpublished and duplicate reviews and counts published ones", () => {
  const dup = TEACHER_REVIEWS[0];
  const hidden: TeacherReview = { ...dup, id: "hidden-1", published: false };
  const orphan: TeacherReview = { ...dup, id: "orphan-1", teacherId: "nobody" };
  const teachers = getTeachers(TEACHER_PROFILES, [...TEACHER_REVIEWS, dup, hidden, orphan]);
  assert.equal(teachers.length, TEACHER_PROFILES.length);
  for (const t of teachers) {
    assert.equal(t.reviewCount, TEACHER_REVIEWS.filter((r) => r.published && r.teacherId === t.id).length);
    assert.ok(t.reviews.every((r) => r.teacherId === t.id));
    assert.equal(new Set(t.reviews.map((r) => r.id)).size, t.reviews.length);
  }
});

test("getTeachers omits empty teachers unless includeEmpty", () => {
  const extra = { id: "t2", slug: "t2", name: "Teacher Two" };
  assert.equal(getTeachers([...TEACHER_PROFILES, extra], TEACHER_REVIEWS).length, TEACHER_PROFILES.length);
  assert.equal(getTeachers([...TEACHER_PROFILES, extra], TEACHER_REVIEWS, { includeEmpty: true }).length, TEACHER_PROFILES.length + 1);
});

test("every bundled featured quote is verbatim in its review", () => {
  for (const r of TEACHER_REVIEWS) {
    if (r.featuredQuote) assert.ok(isVerbatim(r.content, r.featuredQuote), r.id);
  }
});

test("quoteOf prefers the editorial quote and otherwise derives a verbatim snippet", () => {
  const base = TEACHER_REVIEWS[1];
  assert.equal(quoteOf(base), base.featuredQuote);
  const long = { ...base, featuredQuote: undefined, content: `First sentence is here. ${"More words follow. ".repeat(30)}` };
  const q = quoteOf(long);
  assert.ok(q.length <= 151);
  assert.ok(isVerbatim(long.content, q.replace(/…$/, "")));
});
