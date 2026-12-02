import { run, ok, readJson } from "@/lib/broadcast/http";
import { audienceSchema, resolveAudience } from "@/lib/broadcast/audience";
import { getLimits } from "@/lib/broadcast/config";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Real-time selected/eligible counts for an audience definition. Nothing is stored. */
export async function POST(req: Request) {
  return run(async () => {
    const def = audienceSchema.parse((await readJson(req)).audience);
    const [summary, limits] = await Promise.all([resolveAudience(def), getLimits()]);
    return ok({ summary, maxRecipients: limits.maxRecipientsPerCampaign });
  });
}
