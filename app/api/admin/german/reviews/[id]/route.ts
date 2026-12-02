import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/security/cache-policy";
import { audit, badRequest, guardAdmin, revalidateGerman } from "@/lib/german/admin";
import { isVerbatim } from "@/lib/german/validation";

// `content`, `displayName` and `title` are deliberately absent: the student's original words are immutable.
const patchSchema = z
  .object({
    action: z.enum(["publish", "reject", "archive", "restore"]).optional(),
    isFeatured: z.boolean().optional(),
    featuredQuote: z.string().trim().max(400).nullable().optional(),
    editorialTitle: z.string().trim().max(160).nullable().optional(),
    editorialTopic: z.string().trim().max(120).nullable().optional(),
    moderationNote: z.string().trim().max(1000).nullable().optional(),
  })
  .strict();

const NEXT_STATUS = { publish: "PUBLISHED", reject: "REJECTED", archive: "ARCHIVED", restore: "PENDING" } as const;

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const guard = await guardAdmin(req);
  if (!guard.ok) return guard.response;
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.flatten());
  const d = parsed.data;

  const review = await prisma.germanTeacherReview.findUnique({
    where: { id: params.id },
    select: { id: true, content: true, publishedAt: true, teacher: { select: { slug: true } } },
  });
  if (!review) return privateJson({ error: "Review not found." }, { status: 404 });

  if (d.featuredQuote && !isVerbatim(review.content, d.featuredQuote)) {
    return badRequest("The featured quote must be copied exactly from the review.");
  }

  const now = new Date();
  const data: Record<string, unknown> = {};
  if (d.action) {
    data.status = NEXT_STATUS[d.action];
    data.moderatedById = guard.session.adminUserId;
    data.moderatedAt = now;
    if (d.action === "publish" && !review.publishedAt) data.publishedAt = now;
    if (d.action === "reject" || d.action === "archive") data.isFeatured = false;
  }
  for (const k of ["isFeatured", "featuredQuote", "editorialTitle", "editorialTopic", "moderationNote"] as const) {
    if (d[k] === undefined) continue;
    if (k === "isFeatured" && data.isFeatured === false) continue;
    data[k] = d[k] === "" ? null : d[k];
  }
  if (Object.keys(data).length === 0) return badRequest("Nothing to update.");

  const updated = await prisma.germanTeacherReview.update({ where: { id: review.id }, data });
  await audit(req, guard.session.adminUserId, `german.review.${d.action ?? "edit"}`, review.id, { fields: Object.keys(data) });
  revalidateGerman(review.teacher.slug);
  return privateJson({ review: updated });
}
