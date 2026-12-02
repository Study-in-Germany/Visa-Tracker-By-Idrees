import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

/** In-memory sliding-window limiter (used as fast fallback or in unit tests). */
const hits = new Map<string, number[]>();

export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) {
    for (const k of hits.keys()) {
      if (!hits.get(k)!.some((t) => now - t < windowMs)) hits.delete(k);
    }
  }
  return true;
}

/**
 * Persistent Postgres-backed fixed-window rate limiter shared across serverless/node instances.
 * Falls back safely to in-memory limiter if DB is unavailable (e.g. isolated unit tests).
 */
export async function rateLimitPersistent(
  key: string,
  max: number,
  windowMs: number
): Promise<{ ok: boolean; retryAfterSeconds?: number }> {
  try {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + windowMs);
    // Single atomic statement: concurrent requests can neither lose increments nor reset each other's window.
    const rows = await prisma.$queryRaw<{ count: number; expiresAt: Date }[]>`
      INSERT INTO "RateLimitBucket" ("key", "count", "windowStart", "expiresAt")
      VALUES (${key}, 1, ${now}, ${expiresAt})
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "RateLimitBucket"."expiresAt" <= ${now} THEN 1 ELSE "RateLimitBucket"."count" + 1 END,
        "windowStart" = CASE WHEN "RateLimitBucket"."expiresAt" <= ${now} THEN ${now} ELSE "RateLimitBucket"."windowStart" END,
        "expiresAt" = CASE WHEN "RateLimitBucket"."expiresAt" <= ${now} THEN ${expiresAt} ELSE "RateLimitBucket"."expiresAt" END
      RETURNING "count", "expiresAt"`;
    const bucket = rows[0];
    if (!bucket) throw new Error("rate-limit upsert returned no row");

    if (Number(bucket.count) > max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((new Date(bucket.expiresAt).getTime() - now.getTime()) / 1000));
      return { ok: false, retryAfterSeconds };
    }
    return { ok: true };
  } catch {
    // DB unavailable: degrade to the per-instance limiter rather than failing open completely.
    const ok = rateLimit(key, max, windowMs);
    return ok ? { ok: true } : { ok: false, retryAfterSeconds: Math.ceil(windowMs / 1000) };
  }
}

/** Standard 429 response with Retry-After, shared by every limited endpoint. */
export function tooManyRequests(message: string, retryAfterSeconds = 60): NextResponse {
  return NextResponse.json(
    { error: message },
    {
      status: 429,
      headers: {
        "Retry-After": String(Math.max(1, Math.ceil(retryAfterSeconds))),
        "Cache-Control": "private, no-store",
      },
    }
  );
}

/** Returns a 429 response when the limit is exceeded, otherwise null. */
export async function limitOr429(key: string, max: number, windowMs: number, message: string): Promise<NextResponse | null> {
  const r = await rateLimitPersistent(key, max, windowMs);
  return r.ok ? null : tooManyRequests(message, r.retryAfterSeconds ?? Math.ceil(windowMs / 1000));
}
