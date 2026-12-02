import { prisma } from "@/lib/db";
import { run, ok, fail } from "@/lib/broadcast/http";

export const dynamic = "force-dynamic";

type Flags = { duplicateInFile: boolean; knownStudent: boolean; knownSubscriber: boolean; suppressed: boolean; unsubscribed: boolean };

async function flagsFor(importId: string, emails: string[]): Promise<Map<string, Flags>> {
  const lower = emails.map((e) => e.toLowerCase());
  const [dups, students, subs, supp] = await Promise.all([
    prisma.emailImportRow.groupBy({ by: ["email"], where: { importId, email: { in: lower } }, _count: { _all: true } }),
    prisma.$queryRaw<{ email: string }[]>`SELECT lower(email) AS email FROM "Applicant" WHERE email IS NOT NULL AND lower(email) = ANY(${lower}::text[])`,
    prisma.emailSubscription.findMany({ where: { email: { in: lower } }, select: { email: true, status: true } }),
    prisma.emailSuppression.findMany({ where: { email: { in: lower } }, select: { email: true } }),
  ]);
  const dupSet = new Set(dups.filter((d) => d._count._all > 1).map((d) => d.email));
  const stu = new Set(students.map((s) => (s.email || "").toLowerCase()));
  const sub = new Map(subs.map((s) => [s.email, s.status]));
  const sup = new Set(supp.map((s) => s.email));
  const m = new Map<string, Flags>();
  for (const e of lower) m.set(e, { duplicateInFile: dupSet.has(e), knownStudent: stu.has(e), knownSubscriber: sub.get(e) === "SUBSCRIBED", suppressed: sup.has(e), unsubscribed: sub.get(e) === "UNSUBSCRIBED" });
  return m;
}

/** Paged review table plus the import summary (valid / invalid / duplicate / suppressed / consent-pending). */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  return run(async () => {
    const imp = await prisma.emailImport.findUnique({ where: { id: params.id } });
    if (!imp) return fail("Import not found.", 404);
    const u = new URL(req.url);
    const page = Math.max(1, Number(u.searchParams.get("page")) || 1);
    const size = 25;
    const q = (u.searchParams.get("q") || "").trim().slice(0, 80);
    const filter = u.searchParams.get("filter") || "all";
    const where: any = { importId: imp.id };
    if (q) where.OR = [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }];
    if (filter === "invalid") where.validation = "INVALID";
    if (filter === "valid") where.validation = "VALID";
    if (filter === "excluded") where.selected = false;

    const [total, rows] = await Promise.all([
      prisma.emailImportRow.count({ where }),
      prisma.emailImportRow.findMany({ where, orderBy: { id: "asc" }, skip: (page - 1) * size, take: size }),
    ]);
    const flags = await flagsFor(imp.id, rows.map((r) => r.email));
    const items = rows.map((r) => {
      const f = flags.get(r.email.toLowerCase());
      return { id: r.id, email: r.email, name: r.name, fields: r.fields, selected: r.selected, validation: r.validation, consent: f?.suppressed || f?.unsubscribed ? "blocked" : f?.knownSubscriber ? "subscribed" : "pending", flags: f };
    });

    // Summary over the whole import, streamed in chunks so a 20k-row file stays cheap.
    const sum = { total: 0, valid: 0, invalid: 0, duplicate: 0, suppressed: 0, consentPending: 0, selected: 0 };
    let cursor: string | undefined;
    for (;;) {
      const chunk = await prisma.emailImportRow.findMany({ where: { importId: imp.id }, orderBy: { id: "asc" }, take: 2000, ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}) });
      if (!chunk.length) break;
      cursor = chunk[chunk.length - 1].id;
      const cf = await flagsFor(imp.id, chunk.filter((r) => r.validation === "VALID").map((r) => r.email));
      for (const r of chunk) {
        sum.total++;
        if (r.validation === "INVALID") { sum.invalid++; continue; }
        sum.valid++;
        const f = cf.get(r.email.toLowerCase());
        if (f?.duplicateInFile || f?.knownStudent || f?.knownSubscriber) sum.duplicate++;
        if (f?.suppressed || f?.unsubscribed) sum.suppressed++;
        else if (!f?.knownSubscriber) sum.consentPending++;
        if (r.selected) sum.selected++;
      }
    }
    return ok({ import: { id: imp.id, fileName: imp.fileName, fileType: imp.fileType }, summary: sum, items, total, page, size });
  });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  return run(async () => {
    await prisma.emailImport.deleteMany({ where: { id: params.id } });
    return ok({ ok: true });
  });
}
