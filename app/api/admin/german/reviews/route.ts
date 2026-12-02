import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/authorization";
import { privateJson } from "@/lib/security/cache-policy";
import { audit, badRequest, guardAdmin, revalidateGerman } from "@/lib/german/admin";
import { cleanReviewText, isVerbatim, REVIEW_LIMITS } from "@/lib/german/validation";

const STATUSES = ["DRAFT", "PENDING", "PUBLISHED", "REJECTED", "ARCHIVED"] as const;

export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const sp = req.nextUrl.searchParams;
  const status = STATUSES.find((s) => s === sp.get("status"));
  const teacherId = sp.get("teacherId") || undefined;
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(sp.get("pageSize")) || 20));
  const where = { ...(status ? { status } : {}), ...(teacherId ? { teacherId } : {}) };
  const [rows, total, grouped] = await Promise.all([
    prisma.germanTeacherReview.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { teacher: { select: { name: true, slug: true } } },
    }),
    prisma.germanTeacherReview.count({ where }),
    prisma.germanTeacherReview.groupBy({ by: ["status"], where: teacherId ? { teacherId } : {}, _count: { _all: true } }),
  ]);
  return privateJson({
    reviews: rows,
    total,
    page,
    pageSize,
    counts: Object.fromEntries(grouped.map((g) => [g.status, g._count._all])),
  });
}

const createSchema = z.object({
  teacherId: z.string().min(1),
  studentName: z.string().trim().max(REVIEW_LIMITS.nameMax).optional(),
  courseLevel: z.string().trim().max(60).optional(),
  batch: z.string().trim().max(30).optional(),
  content: z.string().min(10).max(20_000),
  editorialTitle: z.string().trim().max(160).optional(),
  editorialTopic: z.string().trim().max(120).optional(),
  featuredQuote: z.string().trim().max(400).optional(),
  status: z.enum(["PENDING", "PUBLISHED"]).default("PENDING"),
});

/** Adds a review collected elsewhere (e.g. WhatsApp). Stored as IMPORTED and never marked verified. */
export async function POST(req: NextRequest) {
  const guard = await guardAdmin(req);
  if (!guard.ok) return guard.response;
  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.flatten());
  const d = parsed.data;
  const content = cleanReviewText(d.content);
  if (d.featuredQuote && !isVerbatim(content, d.featuredQuote)) {
    return badRequest("The featured quote must be copied exactly from the review.");
  }
  const teacher = await prisma.germanTeacher.findUnique({ where: { id: d.teacherId }, select: { id: true, slug: true } });
  if (!teacher) return badRequest("Teacher not found.");
  const now = new Date();
  const review = await prisma.germanTeacherReview.create({
    data: {
      teacherId: teacher.id,
      source: "IMPORTED",
      verified: false,
      status: d.status,
      displayName: d.studentName || null,
      anonymous: !d.studentName,
      courseLevel: d.courseLevel || null,
      batch: d.batch || null,
      content,
      editorialTitle: d.editorialTitle || null,
      editorialTopic: d.editorialTopic || null,
      featuredQuote: d.featuredQuote || null,
      publishedAt: d.status === "PUBLISHED" ? now : null,
      moderatedById: guard.session.adminUserId,
      moderatedAt: now,
    },
  });
  await audit(req, guard.session.adminUserId, "german.review.import", review.id, { teacherId: teacher.id, status: d.status });
  revalidateGerman(teacher.slug);
  return privateJson({ review }, { status: 201 });
}
