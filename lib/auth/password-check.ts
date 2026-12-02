import { passwordProblem } from "@/lib/password";
import { isBreachedPassword } from "./pwned";

/** Full server-side administrator password check: length/pattern rules, then known-breach screening. Returns a sentence or null. */
export async function adminPasswordProblem(password: string, email?: string): Promise<string | null> {
  const rule = passwordProblem(password, email);
  if (rule) return rule;
  if (await isBreachedPassword(password)) return "appears in known data breaches. Choose a different one";
  return null;
}
