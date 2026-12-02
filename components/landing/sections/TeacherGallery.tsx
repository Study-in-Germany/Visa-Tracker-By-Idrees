"use client";

import { useRef } from "react";
import Link from "next/link";
import { NavLink } from "../ui/ButtonFeedback";
import { motion } from "framer-motion";
import { useScrollReveal } from "../animations/useScrollReveal";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { reviewHref, teacherHref, type Teacher } from "../config/teacher-stories";
import TeacherPortrait from "./TeacherPortrait";
import TestimonialWall, { type WallItem } from "./TestimonialWall";

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151515]";

/** Same number of reviews per teacher, so nobody is promoted by volume. */
const PER_TEACHER = 3;

const ico = (d: string) => (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-[#C83228]">
    <path d={d} />
  </svg>
);
const ICONS = {
  time: ico("M8 3v5l3 2M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z"),
  german: ico("M2 4h7M5.5 2v2M3.5 9c2-1 3.5-3 4-5M5 7c.7 1.3 2 2.4 3.5 3M9 14l2.5-6L14 14M9.9 12h3.2"),
  levels: ico("M8 2 2 5l6 3 6-3-6-3ZM2 8l6 3 6-3M2 11l6 3 6-3"),
  reviews: ico("M2.5 3h11v7.5H6.5L3.5 13v-2.5h-1V3Z"),
};

function facts(t: Teacher) {
  const levels = t.courseLevels?.length ? t.courseLevels.join(", ") : "";
  return [
    t.experienceLabel && { icon: ICONS.time, text: `${t.experienceLabel} teaching` },
    t.germanLevel && { icon: ICONS.german, text: `German ${t.germanLevel}` },
    levels && { icon: ICONS.levels, text: `Teaches ${levels}` },
    { icon: ICONS.reviews, text: `${t.reviewCount} ${t.reviewCount === 1 ? "review" : "reviews"}` },
  ].filter(Boolean) as { icon: React.ReactNode; text: string }[];
}

/** Equal-weight faculty gallery plus a combined, attributed review wall. Data-driven: add teachers, nothing else changes. */
export default function TeacherGallery({ teachers }: { teachers: Teacher[] }) {
  const reduced = useReducedMotion();
  const wallRef = useRef<HTMLDivElement>(null);
  useScrollReveal(wallRef);
  if (teachers.length === 0) return null;

  const wall: WallItem[] = [];
  const picks = teachers.map((t) => t.reviews.slice(0, PER_TEACHER));
  for (let i = 0; i < PER_TEACHER; i++)
    teachers.forEach((t, ti) => picks[ti][i] && wall.push({ review: picks[ti][i], teacher: { name: t.name, slug: t.slug } }));

  return (
    <section id="stories" aria-labelledby="teachers-heading" className="mt-24 scroll-mt-28 md:mt-32">
      <h2 id="teachers-heading" className="max-w-[20ch] text-[clamp(1.9rem,3.6vw,3.2rem)] font-semibold leading-[1.05] tracking-[-0.03em] text-[#151515]">
        Meet your teachers.
      </h2>

      <ul className="mt-10 grid grid-cols-1 gap-x-8 gap-y-14 md:mt-14 md:grid-cols-3">
        {teachers.map((t, i) => (
          <motion.li
            key={t.id}
            initial={reduced ? false : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.6, delay: reduced ? 0 : (i % 3) * 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto flex w-full max-w-[420px] flex-col md:max-w-none"
          >
            <Link href={teacherHref(t.slug)} className={`group block ${focusRing}`} aria-label={`${t.name} — full profile`}>
              <div className="overflow-hidden rounded-[6px]">
                <TeacherPortrait
                  teacher={t}
                  sizes="(max-width: 768px) 90vw, 30vw"
                  className="!rounded-none transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                />
              </div>
              <h3 className="mt-5 text-[22px] font-semibold leading-tight tracking-[-0.02em] text-[#151515]">{t.name}</h3>
              {t.headline ? <p className="mt-1 text-[14px] text-[#686866]">{t.headline}</p> : null}
            </Link>
            <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 text-[13.5px] text-[#2a2a29]">
              {facts(t).map((f) => (
                <li key={f.text} className="flex items-center gap-2">
                  {f.icon}
                  <span className="sig-tabular">{f.text}</span>
                </li>
              ))}
            </ul>
            <div className="mt-auto grid grid-cols-2 gap-3 pt-6">
              <NavLink
                href={teacherHref(t.slug)}
                icon={
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="transition-transform duration-200 group-hover/a:translate-x-0.5 motion-reduce:transition-none">
                    <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                }
                className={`group/a inline-flex h-11 items-center justify-center rounded-[6px] bg-[#151515] px-3 text-[14px] font-semibold text-white transition-colors hover:bg-[#2a2a29] ${focusRing}`}
              >
                View profile
              </NavLink>
              <NavLink
                href={reviewHref(t.slug)}
                icon={
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="transition-transform duration-200 group-hover/b:-rotate-12 motion-reduce:transition-none">
                    <path d="M10.5 2.5l3 3L6 13H3v-3l7.5-7.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                  </svg>
                }
                className={`group/b inline-flex h-11 items-center justify-center rounded-[6px] border border-[#151515] px-3 text-[14px] font-semibold text-[#151515] transition-colors hover:bg-[#151515] hover:text-white ${focusRing}`}
              >
                Write a review
              </NavLink>
            </div>
          </motion.li>
        ))}
      </ul>

      {wall.length > 0 ? (
        <div ref={wallRef} className="mt-20 md:mt-28">
          <h3 className="mb-10 text-[clamp(1.5rem,2.6vw,2.2rem)] font-semibold leading-[1.1] tracking-[-0.025em] text-[#151515]">
            In their own words.
          </h3>
          <TestimonialWall items={wall} />
        </div>
      ) : null}
    </section>
  );
}
