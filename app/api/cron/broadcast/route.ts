import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { runBroadcastWorker } from "@/lib/broadcast/worker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function validCronAuth(header: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 16 || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

// GET /api/cron/broadcast: starts due scheduled campaigns and sends the next batches. Call every minute (see EMAIL_BROADCAST_SETUP.md).
export async function GET(req: NextRequest) {
  if (!validCronAuth(req.headers.get("authorization"), process.env.CRON_SECRET)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const result = await runBroadcastWorker({ budgetMs: 45_000 });
  return NextResponse.json({ ran: result !== null, result });
}
