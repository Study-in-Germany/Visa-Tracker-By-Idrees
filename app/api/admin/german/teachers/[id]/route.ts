import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/security/cache-policy";
import { audit, badRequest, guardAdmin, revalidateGerman } from "@/lib/german/admin";
import { teacherPatchSchema } from "@/lib/german/teacher-schema";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const guard = await guardAdmin(req);
  if (!guard.ok) return guard.response;
  const parsed = teacherPatchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.flatten());
  const existing = await prisma.germanTeacher.findUnique({ where: { id: params.id }, select: { id: true } });
  if (!existing) return privateJson({ error: "Teacher not found." }, { status: 404 });
  // The slug is part of public URLs and review links, so it is never changed after creation.
  const teacher = await prisma.germanTeacher.update({ where: { id: existing.id }, data: parsed.data });
  await audit(req, guard.session.adminUserId, "german.teacher.update", teacher.id, { fields: Object.keys(parsed.data) });
  revalidateGerman(teacher.slug);
  return privateJson({ teacher });
}
