// Usage: npm run seed:german
// Idempotently creates the bundled German teachers and their imported student reviews in the database.
// Only MISSING rows are created. Existing rows are never overwritten, and a review's original `content`
// is never touched. Imported reviews are published but NOT verified.
import { prisma } from "../lib/db";
import { TEACHER_PROFILES, TEACHER_REVIEWS } from "../components/landing/config/teacher-stories";

async function main() {
  let teachersCreated = 0;
  let reviewsCreated = 0;

  for (const [index, t] of TEACHER_PROFILES.entries()) {
    const existing = await prisma.germanTeacher.findUnique({ where: { id: t.id }, select: { id: true } });
    if (existing) continue;
    await prisma.germanTeacher.create({
      data: {
        id: t.id,
        slug: t.slug,
        name: t.name,
        imageUrl: t.image ?? null,
        imageAlt: t.imageAlt ?? null,
        headline: t.headline ?? null,
        tagline: t.tagline ?? null,
        intro: t.intro ?? null,
        philosophy: t.philosophy ?? null,
        academicBackground: t.academicBackground ?? null,
        experience: t.experience ?? null,
        approach: t.approach ?? null,
        qualifications: t.qualifications ?? [],
        specializations: t.specializations ?? [],
        levels: t.courseLevels ?? [],
        sortOrder: index,
      },
    });
    teachersCreated++;
  }

  for (const r of TEACHER_REVIEWS) {
    const existing = await prisma.germanTeacherReview.findUnique({ where: { id: r.id }, select: { id: true } });
    if (existing) continue;
    await prisma.germanTeacherReview.create({
      data: {
        id: r.id,
        teacherId: r.teacherId,
        source: "IMPORTED",
        status: r.published ? "PUBLISHED" : "PENDING",
        verified: false,
        displayName: r.studentName,
        anonymous: r.studentName === null,
        courseLevel: r.courseLevel ?? null,
        batch: r.batch ?? null,
        content: r.content,
        featuredQuote: r.featuredQuote ?? null,
        editorialTitle: r.editorialTitle ?? null,
        editorialTopic: r.topic ?? null,
        isFeatured: r.isFeatured ?? false,
        publishedAt: r.published ? new Date() : null,
      },
    });
    reviewsCreated++;
  }

  console.log(`German seed done: ${teachersCreated} teacher(s) and ${reviewsCreated} review(s) created; existing rows left untouched.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
