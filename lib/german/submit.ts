import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { contentFingerprintSource, screenReviewContent, type ReviewSubmitInput } from "./validation";

export const contentHashOf = (content: string) =>
  createHash("sha256").update(contentFingerprintSource(content)).digest("hex");

export type SubmitResult =
  | { ok: true; id: string; slug: string; replay: boolean }
  | { ok: false; status: 400 | 404; error: string; code: string };

/**
 * Public review submission: stored and PUBLISHED immediately (admins remove spam/abuse afterwards).
 * Never marked verified, because attendance is not checked. Safe under concurrency: the idempotency key and the
 * (teacher, content hash) uniqueness are enforced by the database, and a collision returns the existing row.
 */
export async function submitPublicReview(
  input: ReviewSubmitInput,
  ctx: { ipHash: string | null }
): Promise<SubmitResult> {
  const screen = screenReviewContent(input.content);
  if (!screen.ok) return { ok: false, status: 400, error: screen.error, code: "CONTENT_REJECTED" };

  const teacher = await prisma.germanTeacher.findFirst({
    where: { slug: input.teacherSlug, active: true },
    select: { id: true, slug: true },
  });
  if (!teacher) return { ok: false, status: 404, error: "Teacher not found.", code: "TEACHER_NOT_FOUND" };

  const contentHash = contentHashOf(input.content);
  const existing = () =>
    prisma.germanTeacherReview.findFirst({
      where: { OR: [{ idempotencyKey: input.idempotencyKey }, { teacherId: teacher.id, contentHash }] },
      select: { id: true, teacherId: true },
    });
  const replayOf = (r: { id: string; teacherId: string }): SubmitResult =>
    r.teacherId === teacher.id
      ? { ok: true, id: r.id, slug: teacher.slug, replay: true }
      : { ok: false, status: 400, error: "This submission key was already used.", code: "KEY_CONFLICT" };

  const prior = await existing();
  if (prior) return replayOf(prior);

  try {
    const name = input.name?.trim() || null;
    const created = await prisma.germanTeacherReview.create({
      data: {
        teacherId: teacher.id,
        source: "PLATFORM",
        status: "PUBLISHED",
        verified: false,
        idempotencyKey: input.idempotencyKey,
        contentHash,
        submitterHash: ctx.ipHash,
        displayName: name,
        anonymous: !name,
        content: input.content,
        courseLevel: input.courseLevel?.trim() || null,
        publishedAt: new Date(),
        moderationNote: screen.flags.length ? `Auto-flag: ${screen.flags.join("; ")}` : null,
      },
      select: { id: true },
    });
    return { ok: true, id: created.id, slug: teacher.slug, replay: false };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const again = await existing();
      if (again) return replayOf(again);
    }
    throw e;
  }
}
