import { prisma } from "@/lib/db";
import { run, ok } from "@/lib/broadcast/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  return run(async () => {
    const u = new URL(req.url);
    const page = Math.max(1, Number(u.searchParams.get("page")) || 1);
    const size = 25;
    const status = u.searchParams.get("status");
    const q = (u.searchParams.get("q") || "").trim().slice(0, 80);
    const where: any = { campaignId: params.id };
    if (status && /^[A-Z_]+$/.test(status)) where.status = status;
    if (q) where.OR = [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }];
    const [total, items] = await Promise.all([
      prisma.emailCampaignRecipient.count({ where }),
      prisma.emailCampaignRecipient.findMany({ where, orderBy: { email: "asc" }, skip: (page - 1) * size, take: size, select: { id: true, email: true, name: true, source: true, status: true, attempts: true, lastError: true, sentAt: true } }),
    ]);
    return ok({ items, total, page, size });
  });
}
