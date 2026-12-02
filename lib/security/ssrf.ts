import { isIP } from "node:net";

/**
 * Guards server-side fetches of admin/third-party supplied URLs. Allows only http(s) to public hostnames;
 * rejects localhost, private/loopback/link-local/metadata IP literals and credentialed URLs.
 * (Hostname-only check: DNS-rebinding to a private address is not covered, so keep outbound fetches
 * limited to HEAD/GET of home pages and never return response bodies to callers.)
 */
export function isPublicHttpUrl(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return false;
  if (u.username || u.password) return false;
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return false;
  const kind = isIP(host);
  if (kind === 4) {
    const [a, b] = host.split(".").map(Number);
    if (a === 10 || a === 127 || a === 0 || a >= 224) return false;
    if (a === 169 && b === 254) return false; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
  } else if (kind === 6) {
    if (host === "::1" || host === "::" || /^f[cd]/.test(host) || /^fe[89ab]/.test(host) || host.startsWith("::ffff:")) return false;
  } else if (/^\d+$/.test(host) || /^0x/i.test(host)) {
    return false; // integer / hex encoded IPv4
  }
  return true;
}
