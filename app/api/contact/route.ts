import { NextRequest, NextResponse } from "next/server";
import { verifyCsrfOrigin } from "@/lib/security/csrf";
import { getClientIp } from "@/lib/security/client-ip";
import { hashIp } from "@/lib/auth/audit-log";
import { limitOr429 } from "@/lib/rate-limit";
import { contactSubmitSchema } from "@/lib/contact/validation";
import { submitContactMessage } from "@/lib/contact/service";

const NO_STORE = { "Cache-Control": "private, no-store" };
const MIN_FILL_MS = 2_500;

/**
 * Public: send a message to the team by email. No account needed. Protected by same-origin check, size cap,
 * server-side validation (single-line fields cannot carry header-injection characters), honeypot, minimum fill
 * time, per-IP and per-address rate limits, and database-level duplicate protection.
 */
export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_STORE });

  const raw = await req.text();
  if (raw.length > 12_000) return NextResponse.json({ error: "Request too large." }, { status: 413, headers: NO_STORE });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400, headers: NO_STORE });
  }

  const parsed = contactSubmitSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400, headers: NO_STORE });
  const input = parsed.data;

  // Honeypot: pretend success, save nothing.
  if (input.website && input.website.trim() !== "") {
    return NextResponse.json({ ok: true }, { status: 201, headers: NO_STORE });
  }
  const age = Date.now() - input.startedAt;
  if (age < MIN_FILL_MS || age > 7 * 24 * 3_600_000) {
    return NextResponse.json(
      { error: "Please take a moment and try again." },
      { status: 429, headers: { ...NO_STORE, "Retry-After": "5" } }
    );
  }

  const ip = getClientIp(req);
  const limited =
    (await limitOr429(`contact:ip-h:${ip}`, 5, 60 * 60_000, "You've sent several messages in a short time. Please try again later.")) ??
    (await limitOr429(`contact:ip-d:${ip}`, 15, 24 * 60 * 60_000, "Too many messages from your connection today. Please try again tomorrow.")) ??
    (await limitOr429(`contact:email:${input.email}`, 3, 24 * 60 * 60_000, "We already have a few messages from this address. We'll reply as soon as we can."));
  if (limited) return limited;

  try {
    const result = await submitContactMessage(input, { ipHash: hashIp(ip) });
    if (!result.ok) return NextResponse.json({ error: result.error, code: result.code }, { status: result.status, headers: NO_STORE });
    // Reported only after the row is committed. Nothing about the admin notification is exposed to visitors.
    return NextResponse.json({ ok: true, replay: result.replay }, { status: result.replay ? 200 : 201, headers: NO_STORE });
  } catch (err) {
    console.error("[contact] submit failed:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "We couldn't send your message. Please try again, or continue on WhatsApp." }, { status: 500, headers: NO_STORE });
  }
}
