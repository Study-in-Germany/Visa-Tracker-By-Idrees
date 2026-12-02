import { run, ok } from "@/lib/broadcast/http";
import { runBroadcastWorker } from "@/lib/broadcast/worker";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Lets an open admin page nudge the queue forward. Production sending is driven by /api/cron/broadcast or the standalone worker. */
export async function POST() {
  return run(async () => {
    const r = await runBroadcastWorker({ budgetMs: 20_000 });
    return ok({ ran: r !== null, result: r });
  });
}
