import { z } from "zod";
import { cleanReviewText } from "@/lib/german/validation";
import { CONTACT_CATEGORIES, CONTACT_LIMITS, EMAIL_PATTERN } from "./constants";

/** One line of plain text: control characters stripped and all whitespace (including CR/LF) collapsed, which also blocks header injection. */
const oneLine = (min: number, max: number, label: string) =>
  z
    .string()
    .transform((v) => cleanReviewText(v).replace(/\s+/g, " "))
    .pipe(
      z
        .string()
        .min(min, `Please enter at least ${min} characters for your ${label}.`)
        .max(max, `Please keep your ${label} under ${max} characters.`)
    );

const CATEGORY_VALUES = CONTACT_CATEGORIES.map((c) => c.value) as [string, ...string[]];

export const contactSubmitSchema = z.object({
  name: oneLine(CONTACT_LIMITS.nameMin, CONTACT_LIMITS.nameMax, "name"),
  email: z
    .string()
    .transform((v) => v.trim().toLowerCase())
    .pipe(
      z
        .string()
        .max(CONTACT_LIMITS.emailMax, "That email address is too long.")
        .regex(EMAIL_PATTERN, "Please enter a valid email address.")
    ),
  category: z.enum(CATEGORY_VALUES),
  subject: oneLine(CONTACT_LIMITS.subjectMin, CONTACT_LIMITS.subjectMax, "subject"),
  message: z
    .string()
    .transform(cleanReviewText)
    .pipe(
      z
        .string()
        .min(CONTACT_LIMITS.messageMin, `Please write at least ${CONTACT_LIMITS.messageMin} characters.`)
        .max(CONTACT_LIMITS.messageMax, `Please keep your message under ${CONTACT_LIMITS.messageMax} characters.`)
    ),
  idempotencyKey: z.string().min(16).max(80).regex(/^[A-Za-z0-9_-]+$/),
  /** Honeypot: real people never fill this in. */
  website: z.string().max(200).optional(),
  /** Epoch ms when the composer was opened; used to reject instant bot submissions. */
  startedAt: z.number().int().positive(),
});
export type ContactSubmitInput = z.infer<typeof contactSubmitSchema>;

export const CONTACT_STATUSES = ["NEW", "READ", "RESOLVED", "ARCHIVED"] as const;
export const contactStatusPatchSchema = z.object({ status: z.enum(CONTACT_STATUSES) });

/** Same email + same words => same message, whatever the casing or spacing. */
export function contactFingerprintSource(email: string, message: string): string {
  return `${email.trim().toLowerCase()}\n${cleanReviewText(message).toLowerCase().replace(/\s+/g, " ")}`;
}
