/** Rules for admin passwords. Shared by the seed script, the change-password API and the settings form. */
export const PASSWORD_MIN = 15;
const COMMON = [
  "password", "passw0rd", "p@ssw0rd", "changeme", "admin", "letmein", "welcome", "visatracker", "visa-tracker",
  "qwerty", "azerty", "asdfgh", "zxcvbn", "iloveyou", "monkey", "dragon", "football", "baseball", "master",
  "login", "abc123", "trustno1", "sunshine", "princess", "superman", "batman", "starwars", "shadow", "pakistan",
  "123456", "654321", "111111", "000000", "1q2w3e", "temp", "default", "secret", "germany", "deutschland",
];

/** Rejects a single repeated character or a straight run such as "abcdef" / "123456" / "fedcba". */
function isTrivialPattern(p: string): boolean {
  if (/^(.)\1+$/.test(p)) return true;
  const stripped = p.toLowerCase().replace(/[^a-z0-9]/g, "");
  const run = "abcdefghijklmnopqrstuvwxyz0123456789";
  const back = run.split("").reverse().join("");
  for (let i = 0; i + 6 <= stripped.length; i++) {
    const chunk = stripped.slice(i, i + 6);
    if (run.includes(chunk) || back.includes(chunk)) return true;
  }
  return false;
}

/**
 * Length-first policy (NIST 800-63B style): at least 15 characters, long passphrases and password-manager
 * output are welcome, and there are no forced character classes. Common words, trivial patterns and the
 * email name are rejected here; known-breached passwords are rejected server-side by `isBreachedPassword`.
 */
export const PASSWORD_RULES: { id: string; label: string; test: (p: string, email?: string) => boolean }[] = [
  { id: "len", label: `At least ${PASSWORD_MIN} characters (a passphrase works well)`, test: (p) => p.length >= PASSWORD_MIN },
  { id: "common", label: "No common words, simple patterns or your email name", test: (p, email) => {
    const l = p.toLowerCase();
    const name = email?.split("@")[0]?.toLowerCase();
    return !COMMON.some((w) => l.includes(w)) && !isTrivialPattern(p) && !(name && name.length > 2 && l.includes(name));
  } },
];

/** First unmet rule as a sentence, or null when the password is acceptable. */
export function passwordProblem(password: string, email?: string): string | null {
  const failed = PASSWORD_RULES.find((r) => !r.test(password, email));
  return failed ? `must have: ${failed.label.toLowerCase()}` : null;
}
