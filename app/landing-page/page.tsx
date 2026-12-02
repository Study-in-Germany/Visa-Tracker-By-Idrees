import LandingExperience from "@/components/landing/layout/LandingExperience";
import {
  factsLine,
  orderReviews,
  quoteOf,
  reviewerLabel,
  type Teacher,
} from "@/components/landing/config/teacher-stories";
import type { TeacherPreviewData } from "@/components/landing/sections/GermanClassesExperience";
import { loadPublicTeachers } from "@/lib/german/public";
import { loadPublicListingPreview } from "@/lib/listings";

/** Only the few fields the landing section shows leave the server; the full stories stay on the teacher's page. */
function toPreview(t: Teacher): TeacherPreviewData {
  const first = orderReviews(t.reviews)[0];
  return {
    slug: t.slug,
    name: t.name,
    headline: t.headline,
    image: t.image,
    imageAlt: t.imageAlt,
    facts: factsLine(t),
    quote: first ? { text: quoteOf(first), by: reviewerLabel(first) } : undefined,
  };
}

export default async function StudyInGermanyLandingPage() {
  const [teachers, listings] = await Promise.all([loadPublicTeachers(), loadPublicListingPreview(10)]);
  return (
    <LandingExperience
      teachers={teachers.slice(0, 3).map(toPreview)}
      listings={listings.items}
      listingTotal={listings.total}
    />
  );
}
