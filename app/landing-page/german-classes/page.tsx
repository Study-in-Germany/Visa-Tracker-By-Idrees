import type { Metadata } from "next";
import { loadPublicTeachers } from "@/lib/german/public";
import GermanClassesClient from "./GermanClassesClient";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "German classes",
  description: "Live German courses, the teachers behind them, and what their students say.",
};

export default async function GermanClassesPage() {
  const teachers = await loadPublicTeachers();
  return <GermanClassesClient teachers={teachers} />;
}
