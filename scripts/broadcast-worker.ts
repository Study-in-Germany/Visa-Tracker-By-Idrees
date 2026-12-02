/**
 * Standalone Email Broadcast worker for hosts that allow a long-running process (VPS, Railway, Fly, a spare PC).
 *   npm run worker:broadcast
 * It runs the same queue processor as /api/cron/broadcast, so it can replace or complement the cron endpoint.
 * Safe to run next to cron: a Postgres advisory lock allows only one worker at a time.
 */
import { runBroadcastWorker } from "../lib/broadcast/worker";

const INTERVAL_MS = Math.max(5_000, Number(process.env.BROADCAST_WORKER_INTERVAL_MS) || 20_000);
let stopping = false;
process.on("SIGINT", () => { stopping = true; });
process.on("SIGTERM", () => { stopping = true; });

async function main() {
  console.log(`[broadcast-worker] started, polling every ${INTERVAL_MS / 1000}s`);
  while (!stopping) {
    try {
      const r = await runBroadcastWorker({ budgetMs: Math.max(5_000, INTERVAL_MS - 2_000) });
      if (r && (r.processed || r.promoted || r.paused.length || r.completed.length)) console.log("[broadcast-worker]", JSON.stringify(r));
    } catch (e) {
      console.error("[broadcast-worker] cycle failed:", e instanceof Error ? e.message : e);
    }
    await new Promise((res) => setTimeout(res, INTERVAL_MS));
  }
  console.log("[broadcast-worker] stopped");
  process.exit(0);
}

void main();
