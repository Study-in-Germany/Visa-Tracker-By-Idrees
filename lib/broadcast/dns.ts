import { resolveTxt } from "node:dns/promises";
import { isPublicHttpUrl } from "@/lib/security/ssrf";

async function txt(name: string): Promise<string[]> {
  try {
    return (await resolveTxt(name)).map((parts) => parts.join(""));
  } catch {
    return [];
  }
}

export type DnsReport = {
  domain: string;
  spf: { found: boolean; record?: string };
  dmarc: { found: boolean; record?: string; policy?: string };
  dkim: { selector: string | null; found: boolean | null };
};

/** Looks up the authentication records for a sender domain. Read-only; results are advisory. */
export async function checkSenderDns(email: string): Promise<DnsReport> {
  const domain = email.split("@")[1]?.toLowerCase() || "";
  const selector = process.env.BROADCAST_DKIM_SELECTOR?.trim() || null;
  const [root, dmarc, dkim] = await Promise.all([
    txt(domain),
    txt(`_dmarc.${domain}`),
    selector ? txt(`${selector}._domainkey.${domain}`) : Promise.resolve([] as string[]),
  ]);
  const spf = root.find((r) => /^v=spf1\b/i.test(r));
  const dm = dmarc.find((r) => /^v=DMARC1\b/i.test(r));
  return {
    domain,
    spf: { found: !!spf, record: spf },
    dmarc: { found: !!dm, record: dm, policy: dm?.match(/\bp=(\w+)/i)?.[1]?.toLowerCase() },
    dkim: { selector, found: selector ? dkim.some((r) => /v=DKIM1|p=/i.test(r)) : null },
  };
}

/** Server-side reachability check for links and images in a campaign. SSRF-guarded: public http(s) hosts only, HEAD with a short timeout, no bodies read. */
export async function checkUrls(urls: { url: string; kind: "link" | "image"; blockId: string }[]): Promise<{ url: string; kind: "link" | "image"; ok: boolean; blockId: string }[]> {
  const unique = new Map<string, { url: string; kind: "link" | "image"; blockId: string }>();
  for (const u of urls) if (!unique.has(u.url)) unique.set(u.url, u);
  const list = [...unique.values()].slice(0, 40);
  return Promise.all(
    list.map(async (u) => {
      if (!isPublicHttpUrl(u.url)) return { ...u, ok: false };
      try {
        const res = await fetch(u.url, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(6000), headers: { "user-agent": "VisaTrackerPreflight/1.0" } });
        // 3xx is a working link; some sites reject HEAD (405/403) but still serve people.
        return { ...u, ok: res.status < 400 || res.status === 405 || res.status === 403 };
      } catch {
        return { ...u, ok: false };
      }
    })
  );
}
