import { z } from "zod";
import { prisma } from "@/lib/db";
import { run, ok, readJson } from "@/lib/broadcast/http";
import { splitEmailTokens } from "@/lib/broadcast/recipients";

export const dynamic = "force-dynamic";

/** Validates and normalises pasted addresses (comma, semicolon, space or newline separated) and flags duplicates and suppressed addresses. */
export async function POST(req: Request) {
  return run(async () => {
    const { text } = z.object({ text: z.string().max(400_000) }).parse(await readJson(req));
    const tokens = splitEmailTokens(text);
    const seen = new Set<string>();
    const valid: string[] = [];
    const invalid: string[] = [];
    let duplicates = 0;
    for (const t of tokens) {
      if (!t.email) invalid.push(t.raw);
      else if (seen.has(t.email)) duplicates++;
      else {
        seen.add(t.email);
        valid.push(t.email);
      }
    }
    const [supp, subs] = await Promise.all([
      prisma.emailSuppression.findMany({ where: { email: { in: valid } }, select: { email: true } }),
      prisma.emailSubscription.findMany({ where: { email: { in: valid }, status: "UNSUBSCRIBED" }, select: { email: true } }),
    ]);
    return ok({ valid, invalid: invalid.slice(0, 200), duplicates, suppressed: [...new Set([...supp.map((s) => s.email), ...subs.map((s) => s.email)])] });
  });
}
