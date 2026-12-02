import { z } from "zod";
import { run, ok, readJson } from "@/lib/broadcast/http";
import { cancelCampaign, cancelSchedule, confirmCampaign, duplicateCampaign, pauseCampaign, resumeCampaign, reviewCampaign, sendTestEmail, BroadcastError } from "@/lib/broadcast/service";
import { runBroadcastWorker } from "@/lib/broadcast/worker";
import { limitOr429 } from "@/lib/rate-limit";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const schema = z.object({
  action: z.enum(["review", "send", "schedule", "cancel", "unschedule", "pause", "resume", "duplicate", "test"]),
  scheduledAt: z.string().datetime().optional(),
  confirm: z.literal(true).optional(),
  testTo: z.string().max(254).optional(),
  checkLinks: z.boolean().optional(),
});

export async function POST(req: Request, { params }: { params: { id: string } }) {
  return run(async (session) => {
    const body = schema.parse(await readJson(req));
    const id = params.id;
    switch (body.action) {
      case "review":
        return ok(await reviewCampaign(id, { checkLinks: body.checkLinks }));
      case "send":
      case "schedule": {
        const limited = await limitOr429(`broadcast-send:${session.adminUserId}`, 6, 10 * 60_000, "Too many send attempts. Wait a few minutes.");
        if (limited) return limited;
        if (body.confirm !== true) throw new BroadcastError("Explicit confirmation is required to send.");
        let at: Date | null = null;
        if (body.action === "schedule") {
          if (!body.scheduledAt) throw new BroadcastError("Choose a date and time.");
          at = new Date(body.scheduledAt);
        }
        const r = await confirmCampaign(session.adminUserId, id, { scheduledAt: at });
        // Kick the worker briefly so a small campaign starts right away; the cron/worker finishes the rest independently of this browser.
        if (!at) await runBroadcastWorker({ budgetMs: 8000 }).catch(() => null);
        return ok({ ok: true, recipients: r.recipients });
      }
      case "cancel": await cancelCampaign(session.adminUserId, id); return ok({ ok: true });
      case "unschedule": await cancelSchedule(session.adminUserId, id); return ok({ ok: true });
      case "pause": await pauseCampaign(session.adminUserId, id); return ok({ ok: true });
      case "resume": await resumeCampaign(session.adminUserId, id); await runBroadcastWorker({ budgetMs: 8000 }).catch(() => null); return ok({ ok: true });
      case "duplicate": { const c = await duplicateCampaign(session.adminUserId, id); return ok({ id: c.id }); }
      case "test": {
        const limited = await limitOr429(`broadcast-test:${session.adminUserId}`, 10, 10 * 60_000, "Too many test emails. Wait a few minutes.");
        if (limited) return limited;
        const c = await prisma.emailCampaign.findUnique({ where: { id } });
        if (!c) throw new BroadcastError("Campaign not found.", 404);
        const admin = await prisma.adminUser.findUnique({ where: { id: session.adminUserId }, select: { email: true } });
        await sendTestEmail({ actorId: session.adminUserId, adminEmail: admin?.email ?? session.email, to: body.testTo || admin?.email || session.email, subject: c.subject, previewText: c.previewText, content: c.content, senderIdentityId: c.senderIdentityId, replyTo: c.replyTo });
        return ok({ ok: true });
      }
    }
  });
}
