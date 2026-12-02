import { escapeHtml } from "./blocks";

export type RecipientVars = {
  email?: string;
  name?: string | null;
  university?: string | null;
  intake?: string | null;
  embassy?: string | null;
  applicationStatus?: string | null;
};

export const VARIABLES = [
  { key: "firstName", label: "First name", fallback: "there", sample: "Ahmed" },
  { key: "fullName", label: "Full name", fallback: "there", sample: "Ahmed Khan" },
  { key: "university", label: "University", fallback: "", sample: "TU Munich" },
  { key: "intake", label: "Intake", fallback: "", sample: "Winter 2026" },
  { key: "embassy", label: "Embassy", fallback: "", sample: "Islamabad" },
  { key: "applicationStatus", label: "Application status", fallback: "", sample: "Waiting list" },
] as const;

export const SAMPLE_RECIPIENT: RecipientVars = {
  email: "ahmed@example.com", name: "Ahmed Khan", university: "TU Munich", intake: "Winter 2026", embassy: "Islamabad", applicationStatus: "Waiting list",
};

export function firstNameOf(name?: string | null): string {
  const n = (name || "").trim();
  if (!n) return "";
  const first = n.split(/\s+/)[0] || "";
  return first.replace(/[^\p{L}\p{M}'’.-]/gu, "").slice(0, 40);
}

function valueFor(key: string, r: RecipientVars): string {
  switch (key) {
    case "firstName": return firstNameOf(r.name);
    case "fullName": return (r.name || "").trim().slice(0, 120);
    case "university": return (r.university || "").trim().slice(0, 160);
    case "intake": return (r.intake || "").trim().slice(0, 60);
    case "embassy": return (r.embassy || "").trim().slice(0, 60);
    case "applicationStatus": return (r.applicationStatus || "").trim().slice(0, 80);
    default: return "";
  }
}

const TOKEN = /\{\{\s*(firstName|fullName|university|intake|embassy|applicationStatus)\s*(?:\|\s*([^}]{0,60}?))?\s*\}\}/g;

/** Replaces `{{firstName|there}}` tokens. `escape` must be true when the output goes into HTML. */
export function personalize(text: string, r: RecipientVars, escape: boolean): string {
  return text.replace(TOKEN, (_m, key: string, fallback?: string) => {
    const v = valueFor(key, r);
    const def = VARIABLES.find((x) => x.key === key)?.fallback ?? "";
    const out = v || (fallback !== undefined ? fallback.trim() : def);
    return escape ? escapeHtml(out) : out;
  });
}

/** Tokens that would render empty for this recipient (no inline fallback and no default). */
export function missingVariables(text: string, r: RecipientVars): string[] {
  const missing = new Set<string>();
  for (const m of text.matchAll(TOKEN)) {
    const [, key, fb] = m;
    const def = VARIABLES.find((x) => x.key === key)?.fallback ?? "";
    if (!valueFor(key, r) && fb === undefined && !def) missing.add(key);
  }
  return [...missing];
}

export function tokenFor(key: string, fallback?: string): string {
  const fb = fallback ?? VARIABLES.find((v) => v.key === key)?.fallback;
  return fb ? `{{${key}|${fb}}}` : `{{${key}}}`;
}
