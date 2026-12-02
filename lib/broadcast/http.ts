import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { requireAdmin } from "@/lib/auth/authorization";
import { privateJson } from "@/lib/security/cache-policy";
import { BroadcastError } from "./service";
import type { ValidatedAdminSession } from "@/lib/auth/session-store";

type Guard = { ok: true; session: ValidatedAdminSession } | { ok: false; response: NextResponse };

/** Every broadcast route calls this first: server-validated ADMIN session or a 401/403. */
export async function guard(): Promise<Guard> {
  return requireAdmin();
}

export function ok(data: unknown, init?: ResponseInit) {
  return privateJson(data, init);
}

export function fail(message: string, status = 400) {
  return privateJson({ error: message }, { status });
}

export async function run(fn: (session: ValidatedAdminSession) => Promise<NextResponse>): Promise<NextResponse> {
  const g = await guard();
  if (!g.ok) return g.response;
  try {
    return await fn(g.session);
  } catch (e) {
    if (e instanceof BroadcastError) return fail(e.message, e.status);
    if (e instanceof ZodError) return fail(e.issues[0]?.message ? `${e.issues[0].path.join(".") || "input"}: ${e.issues[0].message}` : "Invalid input.", 400);
    console.error("[broadcast]", e instanceof Error ? e.message : e);
    return fail("Something went wrong. Please try again.", 500);
  }
}

export async function readJson(req: Request): Promise<any> {
  try {
    return await req.json();
  } catch {
    throw new BroadcastError("Invalid request body.");
  }
}
