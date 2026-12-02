import type { Metadata } from "next";
import { notFound } from "next/navigation";
import GermanSubpageShell from "@/components/landing/layout/GermanSubpageShell";
import ReviewForm from "@/components/landing/sections/ReviewForm";
import { loadPublicTeacher } from "@/lib/german/public";

export const revalidate = 60;
export const metadata: Metadata = {
  title: "Write a review — German classes",
  robots: { index: false, follow: true },
};

export default async function WriteReviewPage({ params }: { params: { slug: string } }) {
  const teacher = await loadPublicTeacher(params.slug);
  if (!teacher) notFound();
  return (
    <GermanSubpageShell>
      <ReviewForm
        teacher={{ name: teacher.name, slug: teacher.slug, image: teacher.image, imageAlt: teacher.imageAlt, headline: teacher.headline }}
      />
    </GermanSubpageShell>
  );
}
