import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/authorization";
import { logAuthEvent, getRequestIp, getRequestUserAgent } from "@/lib/auth/audit-log";
import { verifyCsrfOrigin } from "@/lib/security/csrf";
import { privateJson } from "@/lib/security/cache-policy";

/** Admin session + same-origin check for state-changing requests. */
export async function guardAdmin(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) return { ok: false as const, response: privateJson({ error: "Forbidden" }, { status: 403 }) };
  const auth = await requireAdmin();
  if (!auth.ok) return { ok: false as const, response: auth.response };
  return { ok: true as const, session: auth.session };
}

export const badRequest = (error: unknown): NextResponse => privateJson({ error }, { status: 400 });

export async function audit(
  req: NextRequest,
  adminUserId: string,
  eventType: string,
  targetId: string,
  metadata?: Record<string, unknown>
) {
  await logAuthEvent({
    eventType,
    actorType: "ADMIN",
    actorId: adminUserId,
    targetId,
    ip: getRequestIp(req),
    userAgent: getRequestUserAgent(req),
    metadata,
  });
}

export function revalidateGerman(slug?: string) {
  revalidatePath("/german-classes");
  revalidatePath("/landing-page/german-classes");
  if (slug) {
    revalidatePath(`/german-classes/teachers/${slug}`);
    revalidatePath(`/landing-page/german-classes/teachers/${slug}`);
  }
}

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
