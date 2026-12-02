import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// GET /api/health — liveness probe. No dependencies, no secrets, no version/infra detail.
export function GET() {
  return NextResponse.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
}
