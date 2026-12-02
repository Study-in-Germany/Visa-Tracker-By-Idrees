import { prisma } from "@/lib/db";
import {
  getTeachers,
  type Teacher,
  type TeacherProfile,
  type TeacherReview,
} from "@/components/landing/config/teacher-stories";

/** Only these columns ever leave the database for public pages. */
const PUBLIC_REVIEW_SELECT = {
  id: true,
  teacherId: true,
  displayName: true,
  anonymous: true,
  title: true,
  content: true,
  courseLevel: true,
  batch: true,
  editorialTitle: true,
  featuredQuote: true,
  editorialTopic: true,
  isFeatured: true,
  source: true,
  verified: true,
} as const;

/**
 * Published teachers with their published reviews.
 * The database is the source of truth once it holds teachers; until the German tables exist or are
 * seeded, the bundled static content is served so the page never breaks.
 */
export async function loadPublicTeachers(): Promise<Teacher[]> {
  try {
    const rows = await prisma.germanTeacher.findMany({
      where: { active: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: {
        id: true,
        slug: true,
        name: true,
        imageUrl: true,
        imageAlt: true,
        headline: true,
        intro: true,
        philosophy: true,
        academicBackground: true,
        qualifications: true,
        experience: true,
        approach: true,
        specializations: true,
        levels: true,
        tagline: true,
        reviews: {
          where: { status: "PUBLISHED" },
          orderBy: [{ publishedAt: "asc" }, { id: "asc" }],
          select: PUBLIC_REVIEW_SELECT,
        },
      },
    });
    if (rows.length === 0) return getTeachers();

    const profiles: TeacherProfile[] = rows.map((t) => ({
      id: t.id,
      slug: t.slug,
      name: t.name,
      image: t.imageUrl ?? undefined,
      imageAlt: t.imageAlt ?? undefined,
      headline: t.headline ?? undefined,
      intro: t.intro ?? undefined,
      philosophy: t.philosophy ?? undefined,
      academicBackground: t.academicBackground ?? undefined,
      qualifications: t.qualifications.length ? t.qualifications : undefined,
      experience: t.experience ?? undefined,
      approach: t.approach ?? undefined,
      specializations: t.specializations.length ? t.specializations : undefined,
      courseLevels: t.levels.length ? t.levels : undefined,
      tagline: t.tagline ?? undefined,
    }));
    const reviews: TeacherReview[] = rows.flatMap((t) =>
      t.reviews.map((r) => ({
        id: r.id,
        teacherId: r.teacherId,
        studentName: r.anonymous ? null : r.displayName?.trim() || null,
        courseLevel: r.courseLevel ?? undefined,
        batch: r.batch ?? undefined,
        topic: r.editorialTopic ?? undefined,
        editorialTitle: r.editorialTitle ?? undefined,
        studentTitle: r.title ?? undefined,
        content: r.content,
        featuredQuote: r.featuredQuote ?? undefined,
        isFeatured: r.isFeatured,
        source: r.source,
        verified: r.verified,
        published: true,
      }))
    );
    // Teachers with zero published reviews stay listed (profile + "write a review") rather than vanishing.
    return getTeachers(profiles, reviews, { includeEmpty: true });
  } catch (err) {
    // Tables not migrated yet, or the database is unreachable: fall back to bundled content.
    console.error("[german] falling back to static teacher content:", (err as Error).message);
    return getTeachers();
  }
}

export async function loadPublicTeacher(slug: string): Promise<Teacher | null> {
  return (await loadPublicTeachers()).find((t) => t.slug === slug) ?? null;
}
