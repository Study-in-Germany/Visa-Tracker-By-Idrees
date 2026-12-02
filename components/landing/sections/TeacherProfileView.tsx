"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { NavLink } from "../ui/ButtonFeedback";
import { motion } from "framer-motion";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { introParagraphs, orderReviews, reviewHref, type Teacher } from "../config/teacher-stories";
import { REVIEW_SCREENSHOTS, TEACHER_SCREENSHOTS } from "../config/teacher-screenshots";
import ScreenshotGallery from "./ScreenshotGallery";
import TeacherPortrait from "./TeacherPortrait";
import ReviewSection from "./ReviewSection";
import TestimonialWall from "./TestimonialWall";

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151515]";
const ease = [0.22, 1, 0.36, 1] as const;

export default function TeacherProfileView({ teacher }: { teacher: Teacher }) {
  const reduced = useReducedMotion();
  const ordered = orderReviews(teacher.reviews);
  const count = ordered.length;
  const [fresh, setFresh] = useState<string>();

  // Arriving from the review form (?r=<id>): jump to the stories and gently highlight the new one.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("r");
    if (!id || !ordered.some((r) => r.id === id)) return;
    setFresh(id);
    window.history.replaceState(null, "", window.location.pathname);
    window.setTimeout(() => document.getElementById("stories")?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" }), 350);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rise = (delay: number) => ({
    initial: reduced ? false : { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: reduced ? 0 : 0.55, delay: reduced ? 0 : delay, ease },
  });

  // Screenshots attached to review records (same masonry gallery as every other teacher).
  const linkedShots = ordered.flatMap((r) => REVIEW_SCREENSHOTS[r.id] ?? []);
  const shots = [...(TEACHER_SCREENSHOTS[teacher.slug] ?? []), ...linkedShots];
  const hasPortrait = !!teacher.image;
  const levels = teacher.courseLevels?.length ? teacher.courseLevels : Array.from(new Set(ordered.map((r) => r.courseLevel).filter(Boolean))) as string[];

  return (
    <div className="relative w-full">
      <Link
        href="/german-classes#stories"
        className={`inline-flex min-h-10 items-center gap-2 text-[14px] font-semibold text-[#686866] hover:text-[#151515] ${focusRing}`}
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M10 3L5 8l5 5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        German classes
      </Link>

      {/* Hero: one balanced composition that fits a laptop viewport */}
      <section
        aria-labelledby="teacher-name"
        className="mt-4 grid grid-cols-[88px_1fr] items-start gap-x-4 gap-y-5 md:mt-6 lg:grid-cols-12 lg:gap-x-14 lg:gap-y-0"
      >
        <motion.div
          {...rise(0.05)}
          className="col-start-1 row-start-1 lg:col-start-8 lg:col-span-5 lg:row-span-2 lg:self-center lg:justify-self-end"
        >
          <div className={`relative w-[88px] max-w-full ${hasPortrait ? "lg:w-[330px] xl:w-[360px]" : "lg:w-[200px]"}`}>
            {hasPortrait ? <span aria-hidden="true" className="absolute -bottom-3 -left-3 hidden h-full w-full rounded-[10px] bg-[#E8E1D6] lg:block" /> : null}
            <motion.div
              className="relative overflow-hidden rounded-[8px] lg:rounded-[10px]"
              initial={reduced ? false : { opacity: 0, scale: 1.03 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: reduced ? 0 : 0.7, ease }}
            >
              <TeacherPortrait teacher={teacher} sizes={hasPortrait ? "(max-width: 1024px) 88px, 330px" : "200px"} priority className={`rounded-none ${hasPortrait ? "lg:aspect-[5/6]" : "aspect-square lg:aspect-square"}`} />
            </motion.div>
          </div>
        </motion.div>

        <motion.div {...rise(0)} className="col-start-2 row-start-1 self-center lg:col-start-1 lg:col-span-7 lg:self-end">
          <p className="sig-eyebrow text-[#C83228]">German teacher</p>
          <h1
            id="teacher-name"
            className="mt-2 text-[clamp(1.6rem,4.4vw,3.1rem)] font-semibold leading-[1.05] tracking-[-0.03em] text-[#151515] [text-wrap:balance] lg:mt-3"
          >
            {teacher.name}
          </h1>
          {teacher.headline ? <p className="mt-2 text-[15px] text-[#686866] lg:text-[17px]">{teacher.headline}</p> : null}
        </motion.div>

        <motion.div {...rise(0.12)} className="col-span-2 row-start-2 lg:col-start-1 lg:col-span-7 lg:mt-6 lg:self-start">
          {teacher.philosophy ? (
            <p className="mb-4 max-w-[36ch] text-[clamp(1.2rem,2vw,1.6rem)] font-medium leading-[1.3] tracking-[-0.02em] text-[#151515]">{teacher.philosophy}</p>
          ) : null}
          {teacher.intro
            ? introParagraphs(teacher.intro).map((para, i) => (
                <p key={i} className={`max-w-[54ch] text-[16px] leading-[1.65] text-[#2a2a29] ${i ? "mt-3" : ""}`}>
                  {para}
                </p>
              ))
            : null}

          {count > 0 ? (
            <a
              href="#stories"
              className={`group ${teacher.intro ? "mt-5" : ""} inline-flex min-h-11 items-center gap-3 ${focusRing}`}
              aria-label={`${count} student ${count === 1 ? "review" : "reviews"} — jump to reviews`}
            >
              <span className="text-[14px] font-semibold text-[#151515]">
                <span className="sig-tabular">{count}</span> student {count === 1 ? "review" : "reviews"}
                {levels.length ? <span className="font-normal text-[#686866]"> · German {levels.join(", ").replace(/German\s+/g, "")}</span> : null}
              </span>
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="text-[#151515] transition-transform group-hover:translate-y-0.5">
                <path d="M8 3v10M4 9l4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </a>
          ) : (
            <p className="text-[14px] text-[#686866]">No reviews yet — be the first to share.</p>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <NavLink
              href={reviewHref(teacher.slug)}
              icon={
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M10.5 2.5l3 3L6 13H3v-3l7.5-7.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                </svg>
              }
              className={`inline-flex h-12 items-center rounded-[6px] bg-[#151515] px-6 text-[14px] font-semibold text-white transition-colors hover:bg-[#2a2a29] ${focusRing}`}
            >
              Write a review
            </NavLink>
            {count > 0 ? (
              <a href="#stories" className={`inline-flex h-12 items-center rounded-full border border-[#151515]/25 px-5 text-[14px] font-semibold text-[#151515] transition-colors hover:border-[#151515] ${focusRing}`}>
                Read reviews
              </a>
            ) : null}
          </div>
        </motion.div>
      </section>

      {count > 0 ? (
        <ReviewSection
          id="stories"
          eyebrow={<><span className="sig-tabular text-[#C83228]">{count}</span> student {count === 1 ? "review" : "reviews"}</>}
          title="In their own words."
          actions={
            <NavLink href={reviewHref(teacher.slug)} className={`inline-flex min-h-11 items-center text-[14px] font-semibold text-[#151515] underline decoration-[#151515]/25 underline-offset-4 hover:decoration-[#151515] ${focusRing}`}>
              Share your own experience
            </NavLink>
          }
        >
          <TestimonialWall items={ordered.map((review) => ({ review }))} />
        </ReviewSection>
      ) : null}

      {shots.length > 0 ? (
        <ReviewSection
          id="messages"
          eyebrow={<><span className="sig-tabular text-[#C83228]">{shots.length}</span> original {linkedShots.length ? "screenshots" : "messages"}</>}
          title="Messages from students."
          note="Screenshots of feedback students sent directly. Select one to enlarge it."
        >
          <ScreenshotGallery shots={shots} teacherName={teacher.name} />
        </ReviewSection>
      ) : null}
    </div>
  );
}
