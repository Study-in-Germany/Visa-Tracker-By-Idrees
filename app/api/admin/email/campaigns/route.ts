import { prisma } from "@/lib/db";
import { run, ok, readJson } from "@/lib/broadcast/http";
import { createCampaign } from "@/lib/broadcast/service";
import { emptyDoc } from "@/lib/broadcast/blocks";
import { getSystemTemplate } from "@/lib/broadcast/templates";
import { z } from "zod";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return run(async () => {
    const u = new URL(req.url);
    const page = Math.max(1, Number(u.searchParams.get("page")) || 1);
    const size = Math.min(50, Math.max(5, Number(u.searchParams.get("size")) || 15));
    const status = u.searchParams.get("status");
    const q = (u.searchParams.get("q") || "").trim().slice(0, 80);
    const where: any = {};
    if (status && /^[A-Z_]+$/.test(status)) where.status = status;
    if (q) where.OR = [{ name: { contains: q, mode: "insensitive" } }, { subject: { contains: q, mode: "insensitive" } }];
    const [total, rows] = await Promise.all([
      prisma.emailCampaign.count({ where }),
      prisma.emailCampaign.findMany({
        where, orderBy: { createdAt: "desc" }, skip: (page - 1) * size, take: size,
        select: { id: true, name: true, subject: true, status: true, recipientCount: true, scheduledAt: true, createdAt: true, startedAt: true, completedAt: true, audience: true, pausedReason: true },
      }),
    ]);
    const ids = rows.map((r) => r.id);
    const groups = ids.length ? await prisma.emailCampaignRecipient.groupBy({ by: ["campaignId", "status"], where: { campaignId: { in: ids } }, _count: { _all: true } }) : [];
    const items = rows.map((r) => {
      const g = groups.filter((x) => x.campaignId === r.id);
      const n = (s: string) => g.find((x) => x.status === s)?._count._all ?? 0;
      const done = g.filter((x) => !["PENDING", "DEFERRED", "PROCESSING"].includes(x.status)).reduce((a, x) => a + x._count._all, 0);
      const a: any = r.audience || {};
      const sources = [a.subscribers && "Subscribers", a.students && "Tracked students", a.manual?.emails?.length && "Manual", a.imports?.importIds?.length && "Imported"].filter(Boolean);
      return { id: r.id, name: r.name, subject: r.subject, status: r.status, recipientCount: r.recipientCount, scheduledAt: r.scheduledAt, createdAt: r.createdAt, pausedReason: r.pausedReason, audience: sources.join(", ") || "Not set", progress: r.recipientCount ? done / r.recipientCount : 0, accepted: n("ACCEPTED"), failed: n("FAILED") + n("BOUNCED") };
    });
    return ok({ items, total, page, size });
  });
}

const createSchema = z.object({ name: z.string().max(120).optional(), templateKey: z.string().max(60).optional(), content: z.unknown().optional(), subject: z.string().max(200).optional(), previewText: z.string().max(200).optional() });

export async function POST(req: Request) {
  return run(async (session) => {
    const body = createSchema.parse(await readJson(req));
    const t = body.templateKey ? getSystemTemplate(body.templateKey) : undefined;
    const c = await createCampaign(session.adminUserId, {
      name: body.name || t?.name || "Untitled campaign",
      subject: body.subject ?? t?.subject ?? "",
      previewText: body.previewText ?? t?.previewText ?? "",
      content: body.content ?? t?.doc ?? emptyDoc(),
    });
    return ok({ id: c.id });
  });
}
