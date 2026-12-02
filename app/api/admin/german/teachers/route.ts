import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/authorization";
import { privateJson } from "@/lib/security/cache-policy";
import { audit, badRequest, guardAdmin, revalidateGerman } from "@/lib/german/admin";
import { teacherCreateSchema } from "@/lib/german/teacher-schema";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const [teachers, counts] = await Promise.all([
    prisma.germanTeacher.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    prisma.germanTeacherReview.groupBy({ by: ["teacherId", "status"], _count: { _all: true } }),
  ]);
  return privateJson({
    teachers: teachers.map((t) => ({
      ...t,
      reviewCounts: Object.fromEntries(counts.filter((c) => c.teacherId === t.id).map((c) => [c.status, c._count._all])),
    })),
  });
}

export async function POST(req: NextRequest) {
  const guard = await guardAdmin(req);
  if (!guard.ok) return guard.response;
  const parsed = teacherCreateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.flatten());
  try {
    const teacher = await prisma.germanTeacher.create({
      data: { ...parsed.data, id: parsed.data.slug } as Prisma.GermanTeacherUncheckedCreateInput,
    });
    await audit(req, guard.session.adminUserId, "german.teacher.create", teacher.id, { slug: teacher.slug });
    revalidateGerman(teacher.slug);
    return privateJson({ teacher }, { status: 201 });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return badRequest("That slug is already in use.");
    throw e;
  }
}
