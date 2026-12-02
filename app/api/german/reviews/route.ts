import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { verifyCsrfOrigin } from "@/lib/security/csrf";
import { getClientIp } from "@/lib/security/client-ip";
import { hashIp } from "@/lib/auth/audit-log";
import { limitOr429 } from "@/lib/rate-limit";
import { reviewSubmitSchema } from "@/lib/german/validation";
import { submitPublicReview } from "@/lib/german/submit";

const NO_STORE = { "Cache-Control": "private, no-store" };
const MIN_FILL_MS = 2_500;

/**
 * Public: publish a teacher review. No account or invitation. Protected by same-origin check, size cap,
 * server-side validation, honeypot, minimum fill time, per-IP and per-teacher rate limits, and DB-level dedupe.
 */
export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_STORE });

  const raw = await req.text();
  if (raw.length > 16_000) return NextResponse.json({ error: "Request too large." }, { status: 413, headers: NO_STORE });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400, headers: NO_STORE });
  }
  const parsed = reviewSubmitSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400, headers: NO_STORE });
  const input = parsed.data;

  // Honeypot: pretend success, save nothing.
  if (input.website && input.website.trim() !== "") {
    return NextResponse.json({ ok: true, review: { id: "ok" } }, { status: 201, headers: NO_STORE });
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
    (await limitOr429(`german-review:ip-h:${ip}`, 5, 60 * 60_000, "Too many reviews from your connection. Please try again later.")) ??
    (await limitOr429(`german-review:ip-d:${ip}`, 20, 24 * 60 * 60_000, "Too many reviews from your connection. Please try again tomorrow.")) ??
    (await limitOr429(`german-review:t:${input.teacherSlug}:${ip}`, 3, 60 * 60_000, "You've already shared a few reviews for this teacher. Please try again later."));
  if (limited) return limited;

  try {
    const result = await submitPublicReview(input, { ipHash: hashIp(ip) });
    if (!result.ok) return NextResponse.json({ error: result.error, code: result.code }, { status: result.status, headers: NO_STORE });
    if (!result.replay) {
      revalidatePath("/german-classes");
      revalidatePath("/landing-page/german-classes");
      revalidatePath(`/german-classes/teachers/${result.slug}`);
      revalidatePath(`/landing-page/german-classes/teachers/${result.slug}`);
    }
    // Reported only after the row is committed.
    return NextResponse.json(
      { ok: true, review: { id: result.id }, replay: result.replay },
      { status: result.replay ? 200 : 201, headers: NO_STORE }
    );
  } catch (err) {
    console.error("[german-review] submit failed:", (err as Error).message);
    return NextResponse.json({ error: "We couldn't save your review. Please try again." }, { status: 500, headers: NO_STORE });
  }
}
