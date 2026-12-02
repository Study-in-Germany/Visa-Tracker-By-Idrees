import { z } from "zod";
import { prisma } from "@/lib/db";
import { run, ok, readJson, fail } from "@/lib/broadcast/http";
import { normalizeEmail } from "@/lib/broadcast/recipients";
import { audit, newSubscriptionToken } from "@/lib/broadcast/config";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return run(async () => {
    const u = new URL(req.url);
    const page = Math.max(1, Number(u.searchParams.get("page")) || 1);
    const size = 25;
    const view = u.searchParams.get("view") === "suppressed" ? "suppressed" : "subscribers";
    const q = (u.searchParams.get("q") || "").trim().slice(0, 80);
    if (view === "suppressed") {
      const where: any = q ? { email: { contains: q, mode: "insensitive" } } : {};
      const [total, items] = await Promise.all([prisma.emailSuppression.count({ where }), prisma.emailSuppression.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * size, take: size })]);
      return ok({ total, page, size, items });
    }
    const status = u.searchParams.get("status");
    const where: any = {};
    if (status && ["SUBSCRIBED", "UNSUBSCRIBED", "PENDING"].includes(status)) where.status = status;
    if (q) where.OR = [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }];
    const [total, items] = await Promise.all([
      prisma.emailSubscription.count({ where }),
      prisma.emailSubscription.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * size, take: size, select: { id: true, email: true, name: true, status: true, consentSource: true, consentAt: true, unsubscribedAt: true, createdAt: true, categories: true } }),
    ]);
    return ok({ total, page, size, items });
  });
}

const addSchema = z.object({ action: z.enum(["subscribe", "suppress"]), email: z.string().max(254), name: z.string().max(120).optional(), consentSource: z.string().trim().min(3).max(120).optional(), note: z.string().max(200).optional() });

/** Adds a subscriber (requires a stated consent source) or manually suppresses an address. A suppressed or unsubscribed address can never be re-subscribed here. */
export async function POST(req: Request) {
  return run(async (session) => {
    const body = addSchema.parse(await readJson(req));
    const email = normalizeEmail(body.email);
    if (!email) return fail("Enter a valid email address.");
    if (body.action === "suppress") {
      await prisma.emailSuppression.upsert({ where: { email }, create: { email, reason: "MANUAL", note: body.note }, update: {} });
      await prisma.emailSubscription.updateMany({ where: { email }, data: { status: "UNSUBSCRIBED", unsubscribedAt: new Date() } });
      await audit(session.adminUserId, "subscription.suppress", "email", undefined, { domain: email.split("@")[1] });
      return ok({ ok: true });
    }
    if (!body.consentSource) return fail("State where this person gave their consent.");
    const [supp, existing] = await Promise.all([prisma.emailSuppression.findUnique({ where: { email } }), prisma.emailSubscription.findUnique({ where: { email } })]);
    if (supp || existing?.status === "UNSUBSCRIBED") return fail("This address is suppressed or unsubscribed and can not be re-subscribed by an administrator.", 409);
    if (existing) {
      await prisma.emailSubscription.update({ where: { email }, data: { status: "SUBSCRIBED", consentAt: new Date(), consentSource: body.consentSource } });
    } else {
      await prisma.emailSubscription.create({ data: { email, name: body.name, status: "SUBSCRIBED", categories: ["general"], consentAt: new Date(), consentSource: body.consentSource, token: newSubscriptionToken() } });
    }
    await audit(session.adminUserId, "subscription.add", "email", undefined, { domain: email.split("@")[1], source: body.consentSource });
    return ok({ ok: true });
  });
}
