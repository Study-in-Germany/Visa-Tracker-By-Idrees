import { z } from "zod";

export const REVIEW_LIMITS = { contentMin: 20, contentMax: 4000, nameMax: 60, levelMax: 30 } as const;

/** Normalises line endings, strips control characters and collapses runs of blank lines. Plain text only. */
export function cleanReviewText(input: string): string {
  return input
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const oneLine = (max: number) =>
  z
    .string()
    .transform((v) => cleanReviewText(v).replace(/\s+/g, " "))
    .pipe(z.string().max(max));

export const reviewSubmitSchema = z.object({
  teacherSlug: z.string().min(1).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name: oneLine(REVIEW_LIMITS.nameMax).optional(),
  content: z
    .string()
    .transform(cleanReviewText)
    .pipe(
      z
        .string()
        .min(REVIEW_LIMITS.contentMin, `Please write at least ${REVIEW_LIMITS.contentMin} characters.`)
        .max(REVIEW_LIMITS.contentMax, `Please keep it under ${REVIEW_LIMITS.contentMax} characters.`)
    ),
  courseLevel: oneLine(REVIEW_LIMITS.levelMax).optional(),
  idempotencyKey: z.string().min(16).max(80).regex(/^[A-Za-z0-9_-]+$/),
  /** Honeypot: real users never fill this in. */
  website: z.string().max(200).optional(),
  /** Epoch ms when the form was opened; used to reject instant bot submissions. */
  startedAt: z.number().int().positive(),
});
export type ReviewSubmitInput = z.infer<typeof reviewSubmitSchema>;

/** Source text for the duplicate fingerprint: same words, same teacher => same review. */
export function contentFingerprintSource(content: string): string {
  return cleanReviewText(content).toLowerCase().replace(/\s+/g, " ");
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /(?:\+?\d[\s().-]?){9,}/;
const LINK_RE = /(?:https?:\/\/|www\.)\S+/gi;

/** Cheap spam / privacy screen. Links are refused; emails and phone numbers are flagged for the moderator. */
export function screenReviewContent(content: string): { ok: true; flags: string[] } | { ok: false; error: string } {
  if ((content.match(LINK_RE)?.length ?? 0) > 0) return { ok: false, error: "Please remove links from your review." };
  const flags: string[] = [];
  if (EMAIL_RE.test(content)) flags.push("contains an email address");
  if (PHONE_RE.test(content)) flags.push("contains a phone-number-like sequence");
  return { ok: true, flags };
}

/** A featured quote is only valid when it is a verbatim part of the original review. */
export function isVerbatim(content: string, quote: string): boolean {
  const norm = (s: string) => s.replace(/\s+/g, " ").trim();
  return norm(quote).length > 0 && norm(content).includes(norm(quote));
}
