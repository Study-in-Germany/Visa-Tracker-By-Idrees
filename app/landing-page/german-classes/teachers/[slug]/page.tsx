import type { Metadata } from "next";
import { notFound } from "next/navigation";
import GermanSubpageShell from "@/components/landing/layout/GermanSubpageShell";
import TeacherProfileView from "@/components/landing/sections/TeacherProfileView";
import { loadPublicTeacher } from "@/lib/german/public";

export const revalidate = 60;

type Props = { params: { slug: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const teacher = await loadPublicTeacher(params.slug);
  if (!teacher) return { title: "Teacher not found" };
  return {
    title: `${teacher.name} — German classes`,
    description: teacher.intro ?? `${teacher.name}, German language teacher. Read what students say about learning with them.`,
  };
}

export default async function TeacherProfilePage({ params }: Props) {
  const teacher = await loadPublicTeacher(params.slug);
  if (!teacher) notFound();
  return (
    <GermanSubpageShell>
      <TeacherProfileView teacher={teacher} />
    </GermanSubpageShell>
  );
}
