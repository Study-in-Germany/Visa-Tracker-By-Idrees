/**
 * Resolves the client IP for rate limiting / audit hashing.
 *
 * Order matters: platform-set headers first (Vercel overwrites `x-vercel-forwarded-for` and
 * `x-real-ip` and they cannot be supplied by the client), and only then X-Forwarded-For.
 * For X-Forwarded-For the RIGHTMOST entry is used because it is the one appended by the
 * nearest trusted proxy; the leftmost entry is attacker-controlled when a client sends its own
 * header, which would let anyone rotate rate-limit keys at will.
 */
export function getClientIp(req?: { headers: Headers } | null): string {
  if (!req) return "unknown";
  const h = req.headers;
  const vercel = h.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercel) return vercel.slice(0, 64);
  const real = h.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);
  const xff = h.get("x-forwarded-for");
  if (xff) {
    const parts = xff.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1].slice(0, 64);
  }
  return "unknown";
}
