// Shared (client + server) contact-form constants. No server-only imports here.

export const CONTACT_CATEGORIES = [
  { value: "GENERAL", label: "General inquiry" },
  { value: "UNIVERSITIES", label: "Universities & programmes" },
  { value: "VISA_TRACKER", label: "Visa tracker" },
  { value: "GERMAN_CLASSES", label: "German language classes" },
  { value: "ACCOMMODATION", label: "Accommodation" },
  { value: "TECHNICAL", label: "Technical issue" },
  { value: "FEEDBACK", label: "Feedback & suggestions" },
  { value: "OTHER", label: "Something else" },
] as const;

export type ContactCategoryValue = (typeof CONTACT_CATEGORIES)[number]["value"];

export const CONTACT_CATEGORY_LABELS: Record<string, string> = Object.fromEntries(
  CONTACT_CATEGORIES.map((c) => [c.value, c.label])
);

export const CONTACT_LIMITS = {
  nameMin: 2,
  nameMax: 80,
  emailMax: 254,
  subjectMin: 3,
  subjectMax: 120,
  messageMin: 10,
  messageMax: 2000,
} as const;

/** Sender name used in the WhatsApp message and admin email. */
export const CONTACT_BRAND = "Study in Germany by Idrees";

// Deliberately simple: the mail server is the final judge. Rejects whitespace, missing parts and control characters.
export const EMAIL_PATTERN = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}$/;
