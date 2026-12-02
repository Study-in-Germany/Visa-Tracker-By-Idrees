import { prisma } from "@/lib/db";
import { run, ok } from "@/lib/broadcast/http";
import { studentFiltersSchema, studentWhere } from "@/lib/broadcast/audience";

export const dynamic = "force-dynamic";

const SORTS: Record<string, any> = { name: { name: "asc" }, createdAt: { createdAt: "desc" }, university: { university: "asc" }, consulate: { consulate: "asc" }, visaStatus: { visaStatus: "asc" } };

function parseFilters(u: URL) {
  const list = (k: string) => (u.searchParams.get(k) || "").split("|").map((s) => s.trim()).filter(Boolean).slice(0, 50);
  const raw: Record<string, unknown> = {};
  for (const k of ["consulate", "university", "intake", "visaStatus", "waitingListCategory"]) {
    const v = list(k);
    if (v.length) raw[k] = v;
  }
  for (const k of ["registeredFrom", "registeredTo", "dateField", "dateFrom", "dateTo", "q"]) if (u.searchParams.get(k)) raw[k] = u.searchParams.get(k);
  return studentFiltersSchema.parse(raw);
}

/** Paged, sortable student list with per-row consent state, so admins see who can actually be emailed. */
export async function GET(req: Request) {
  return run(async () => {
    const u = new URL(req.url);
    const filters = parseFilters(u);
    const page = Math.max(1, Number(u.searchParams.get("page")) || 1);
    const size = Math.min(100, Math.max(10, Number(u.searchParams.get("size")) || 25));
    const sort = SORTS[u.searchParams.get("sort") || "name"] || SORTS.name;
    const where = studentWhere(filters);
    const [total, rows, facets] = await Promise.all([
      prisma.applicant.count({ where }),
      prisma.applicant.findMany({ where, orderBy: [sort, { id: "asc" }], skip: (page - 1) * size, take: size, select: { id: true, publicId: true, name: true, email: true, university: true, intake: true, consulate: true, visaStatus: true, createdAt: true } }),
      u.searchParams.get("facets")
        ? Promise.all([
            prisma.applicant.groupBy({ by: ["university"], where: { approval: "APPROVED", university: { not: null } }, _count: { _all: true }, orderBy: { _count: { university: "desc" } }, take: 60 }),
            prisma.applicant.groupBy({ by: ["intake"], where: { approval: "APPROVED", intake: { not: null } }, _count: { _all: true } }),
            prisma.applicant.groupBy({ by: ["consulate"], where: { approval: "APPROVED" }, _count: { _all: true } }),
            prisma.applicant.groupBy({ by: ["waitingListCategory"], where: { approval: "APPROVED", waitingListCategory: { not: null } }, _count: { _all: true } }),
          ])
        : null,
    ]);
    const emails = rows.map((r) => r.email!.toLowerCase());
    const [subs, supp] = await Promise.all([
      prisma.emailSubscription.findMany({ where: { email: { in: emails } }, select: { email: true, status: true } }),
      prisma.emailSuppression.findMany({ where: { email: { in: emails } }, select: { email: true } }),
    ]);
    const sm = new Map(subs.map((s) => [s.email, s.status]));
    const ss = new Set(supp.map((s) => s.email));
    return ok({
      total, page, size,
      items: rows.map((r) => {
        const e = r.email!.toLowerCase();
        const st = sm.get(e);
        return { id: r.id, publicId: r.publicId, name: r.name, email: r.email, university: r.university, intake: r.intake, embassy: r.consulate, visaStatus: r.visaStatus, registeredAt: r.createdAt, consent: ss.has(e) ? "suppressed" : st === "UNSUBSCRIBED" ? "unsubscribed" : st === "SUBSCRIBED" ? "subscribed" : "unconfirmed" };
      }),
      facets: facets ? { universities: facets[0].map((f) => f.university), intakes: facets[1].map((f) => f.intake), embassies: facets[2].map((f) => f.consulate), categories: facets[3].map((f) => f.waitingListCategory) } : undefined,
    });
  });
}
