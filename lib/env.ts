/**
 * Startup environment validation. Returns problems instead of throwing so it is unit-testable;
 * `assertProductionEnv` (called from instrumentation.ts) throws only for settings that make the
 * app unsafe or non-functional. Never logs values.
 */
export type EnvReport = { fatal: string[]; warnings: string[] };

export function checkEnv(env: NodeJS.ProcessEnv = process.env): EnvReport {
  const fatal: string[] = [];
  const warnings: string[] = [];
  const isProd = env.NODE_ENV === "production";

  if (!env.DATABASE_URL) fatal.push("DATABASE_URL is not set");
  if (!env.AUTH_SECRET) fatal.push("AUTH_SECRET is not set");
  else if (env.AUTH_SECRET.length < 32) fatal.push("AUTH_SECRET must be at least 32 characters");

  if (isProd) {
    if (!env.SITE_URL) warnings.push("SITE_URL is not set (email links and CSRF origin allow-list fall back to request host)");
    else if (!/^https:\/\//i.test(env.SITE_URL)) warnings.push("SITE_URL should use https:// in production");
    if (!env.CRON_SECRET || env.CRON_SECRET.length < 16) warnings.push("CRON_SECRET is missing or shorter than 16 characters; /api/cron/refresh will reject every call");
    if (!env.GMAIL_APP_PASSWORD && !env.SMTP_PASS) warnings.push("No SMTP credentials configured; OTP and notification emails cannot be sent");
    if (!env.S3_BUCKET) warnings.push("S3_BUCKET is not set; listing photos need object storage in production");
  }
  return { fatal, warnings };
}

export function assertProductionEnv(): void {
  const { fatal, warnings } = checkEnv();
  for (const w of warnings) console.warn(JSON.stringify({ level: "warn", event: "env.warning", message: w }));
  if (fatal.length) {
    const message = `Invalid environment: ${fatal.join("; ")}`;
    console.error(JSON.stringify({ level: "error", event: "env.invalid", message }));
    throw new Error(message);
  }
}
