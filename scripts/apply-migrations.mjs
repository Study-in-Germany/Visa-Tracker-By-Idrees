// Applies the additive, idempotent migrations during the production build so no manual step is needed.
// The production DB history has diverged from the repo, so `prisma migrate deploy` is not used.
// Skipped: 0-6 (baseline, already present) and 10_remove_admin_mfa (would drop obsolete MFA data; columns are harmless).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

if (!process.env.DATABASE_URL) {
  console.log("apply-migrations: DATABASE_URL not set, skipping.");
  process.exit(0);
}
const SKIP = new Set(["10_remove_admin_mfa"]);
const dir = path.join(process.cwd(), "prisma", "migrations");
const list = fs
  .readdirSync(dir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && /^\d+_/.test(d.name))
  .map((d) => d.name)
  .filter((n) => parseInt(n, 10) >= 7 && !SKIP.has(n))
  .sort((a, b) => parseInt(a, 10) - parseInt(b, 10) || a.localeCompare(b));

const isWin = process.platform === "win32";
for (const name of list) {
  const file = path.join(dir, name, "migration.sql");
  if (!fs.existsSync(file)) continue;
  console.log(`apply-migrations: ${name}`);
  const r = spawnSync(isWin ? "npx.cmd" : "npx", ["prisma", "db", "execute", "--file", file, "--schema", "prisma/schema.prisma"], {
    stdio: "inherit",
    shell: isWin,
  });
  if (r.status !== 0) {
    console.error(`apply-migrations: ${name} failed; aborting build so the previous deployment stays live.`);
    process.exit(r.status ?? 1);
  }
}
console.log("apply-migrations: done.");
