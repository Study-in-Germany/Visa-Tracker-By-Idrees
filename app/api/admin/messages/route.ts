import { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/authorization";
import { privateJson } from "@/lib/security/cache-policy";
import { CONTACT_CATEGORIES } from "@/lib/contact/constants";
import { CONTACT_STATUSES } from "@/lib/contact/validation";

// GET /api/admin/messages?status=NEW|READ|RESOLVED|ARCHIVED&category=&q=&page=&pageSize=
export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const sp = req.nextUrl.searchParams;
  const status = CONTACT_STATUSES.find((s) => s === sp.get("status"));
  const category = CONTACT_CATEGORIES.find((c) => c.value === sp.get("category"))?.value;
  const q = sp.get("q")?.trim().slice(0, 80);
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(sp.get("pageSize")) || 20));

  const where: Prisma.ContactMessageWhereInput = {
    ...(status ? { status } : {}),
    ...(category ? { category } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
            { subject: { contains: q, mode: "insensitive" } },
            { message: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [rows, total, grouped] = await Promise.all([
    prisma.contactMessage.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true, name: true, email: true, category: true, subject: true, message: true,
        status: true, notifyStatus: true, createdAt: true,
      },
    }),
    prisma.contactMessage.count({ where }),
    prisma.contactMessage.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);

  return privateJson({
    // The list only needs a preview; the full text comes from the detail endpoint.
    items: rows.map(({ message, ...r }) => ({ ...r, preview: message.length > 160 ? `${message.slice(0, 157)}…` : message })),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
    counts: Object.fromEntries(grouped.map((g) => [g.status, g._count._all])),
  });
}
