"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ensureGsapPlugins, gsap, ScrollTrigger } from "@/app/landing-page/animations/gsap";
import { ArrowUpRightIcon } from "@/app/landing-page/components/LandingIcons";
import MagneticButton from "../animations/MagneticButton";
import {
  GERMAN_CLASSES_COPY,
  GERMAN_CLASSES_PAGE_COPY,
  LANDING_PHOTOS,
} from "../config/landing-content";
import { teacherHref } from "../config/teacher-stories";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { useContinuousCanvas } from "../layout/ContinuousCanvas";
import TeacherPortrait from "./TeacherPortrait";

/** Compact, server-prepared teacher summary built only from published teacher and review data. */
export interface TeacherPreviewData {
  slug: string;
  name: string;
  headline?: string;
  image?: string;
  imageAlt?: string;
  facts: string;
  quote?: { text: string; by: string };
}

// The same level photography the German classes page uses for A1, A2 and B1.
const LEVEL_PHOTOS = [
  LANDING_PHOTOS.germanClassroom,
  LANDING_PHOTOS.studentLifeCampus,
  LANDING_PHOTOS.tuebingenAula,
];

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151515]";

export default function GermanClassesExperience({ teachers }: { teachers: TeacherPreviewData[] }) {
  const sectionRef = useRef<HTMLElement>(null);
  const reducedMotion = useReducedMotion();
  const { setThemeProgress } = useContinuousCanvas();
  const [levelIdx, setLevelIdx] = useState(0);

  useEffect(() => {
    if (reducedMotion) return;
    ensureGsapPlugins();

    const section = sectionRef.current;
    if (!section) return;

    const ctx = gsap.context(() => {
      // Smooth continuous dark -> light canvas interpolation as the German classes chapter enters
      ScrollTrigger.create({
        trigger: section,
        start: "top 92%",
        end: "top 32%",
        scrub: true,
        onUpdate: (self) => {
          setThemeProgress(1 - self.progress);
        },
        onEnterBack: () => setThemeProgress(0),
        onLeave: () => setThemeProgress(0),
        onLeaveBack: () => setThemeProgress(1),
      });
    }, section);

    return () => ctx.revert();
  }, [reducedMotion, setThemeProgress]);

  const levels = GERMAN_CLASSES_COPY.levels;
  const level = levels[levelIdx];
  const photo = LEVEL_PHOTOS[levelIdx];
  const teacher = teachers[0];
  const fade = reducedMotion ? { duration: 0 } : { duration: 0.35, ease: "easeOut" as const };

  const onTabKey = (e: React.KeyboardEvent, idx: number) => {
    const last = levels.length - 1;
    let next = idx;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = idx === last ? 0 : idx + 1;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = idx === 0 ? last : idx - 1;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = last;
    else return;
    e.preventDefault();
    setLevelIdx(next);
    document.getElementById(`german-level-tab-${next}`)?.focus();
  };

  return (
    <section
      id="german-classes"
      ref={sectionRef}
      aria-labelledby="german-classes-heading"
      className="relative py-20 md:py-28"
      style={{ color: "var(--canvas-fg, #151515)" }}
    >
      <div className="sig-container">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-[680px]">
            <p className="sig-eyebrow" style={{ color: "var(--canvas-muted, #686866)" }}>
              {GERMAN_CLASSES_COPY.eyebrow}
            </p>
            <h2 id="german-classes-heading" className="sig-section-title mt-4">
              {GERMAN_CLASSES_COPY.headline}
            </h2>
            <p className="sig-lead mt-5 max-w-[50ch]" style={{ color: "var(--canvas-muted, #686866)" }}>
              {GERMAN_CLASSES_COPY.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <MagneticButton href={GERMAN_CLASSES_COPY.cta.href} variant="pill-dark">
              <span>{GERMAN_CLASSES_COPY.cta.label}</span>
              <ArrowUpRightIcon size={16} className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </MagneticButton>
            <MagneticButton href={GERMAN_CLASSES_COPY.secondaryCta.href} variant="outline">
              <span>{GERMAN_CLASSES_COPY.secondaryCta.label}</span>
            </MagneticButton>
          </div>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-10 md:mt-16 lg:grid-cols-12 lg:gap-14">
          {/* Course progression: A1 -> A2 -> B1 with the level's own photograph */}
          <div className="lg:col-span-7">
            <div className="relative aspect-[16/11] w-full overflow-hidden rounded-[10px] bg-[#E8E6E1]">
              <AnimatePresence initial={false}>
                <motion.div
                  key={levelIdx}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={fade}
                  className="absolute inset-0"
                >
                  <Image
                    src={photo.src}
                    alt={photo.alt}
                    fill
                    sizes="(max-width: 1024px) 100vw, 56vw"
                    className="object-cover object-center"
                  />
                </motion.div>
              </AnimatePresence>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3"
                style={{ background: "linear-gradient(180deg, rgba(21,21,21,0) 0%, rgba(21,21,21,0.55) 100%)" }}
              />
              <p className="absolute bottom-4 left-5 text-[#F6F5F3]">
                <span className="sig-tabular text-[13px] font-semibold tracking-[0.08em] text-[#F6F5F3]/80">
                  {level.code}
                </span>
                <span className="mt-0.5 block text-[22px] font-semibold tracking-[-0.02em] md:text-[26px]">
                  {level.title}
                </span>
              </p>
            </div>

            <div
              role="tablist"
              aria-label="German course levels"
              className="relative mt-6 grid grid-cols-3"
            >
              {/* Progress rail behind the steps */}
              <div aria-hidden="true" className="absolute left-0 right-0 top-[7px] h-px bg-[#151515]/15" />
              <div
                aria-hidden="true"
                className="absolute left-0 top-[7px] h-px bg-[#151515] transition-[width] duration-500 ease-out motion-reduce:transition-none"
                style={{ width: `${(levelIdx / (levels.length - 1)) * 100}%` }}
              />
              {levels.map((lv, idx) => {
                const selected = idx === levelIdx;
                const passed = idx <= levelIdx;
                return (
                  <button
                    key={lv.code}
                    id={`german-level-tab-${idx}`}
                    role="tab"
                    type="button"
                    aria-selected={selected}
                    aria-controls="german-level-panel"
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setLevelIdx(idx)}
                    onKeyDown={(e) => onTabKey(e, idx)}
                    className={`relative flex min-h-11 flex-col items-start gap-2 text-left ${idx === levels.length - 1 ? "items-end text-right" : idx === 1 ? "items-center text-center" : ""} ${focusRing}`}
                  >
                    <span
                      aria-hidden="true"
                      className="block h-[15px] w-[15px] rounded-full border-2 transition-colors"
                      style={{
                        borderColor: passed ? "#151515" : "rgba(21,21,21,0.25)",
                        backgroundColor: selected ? "#C83228" : passed ? "#151515" : "var(--canvas-bg, #F6F5F3)",
                      }}
                    />
                    <span className="sig-tabular text-[15px] font-semibold" style={{ color: selected ? "#151515" : "#686866" }}>
                      {lv.code}
                      <span className="ml-2 hidden font-medium sm:inline">{lv.title}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected level detail, then the teacher with real student feedback */}
          <div className="flex flex-col lg:col-span-5">
            <div id="german-level-panel" role="tabpanel" aria-labelledby={`german-level-tab-${levelIdx}`} aria-live="polite">
              <p className="sig-tabular text-[13px] font-semibold tracking-[0.06em] text-[#C83228]">
                Level {level.code}
              </p>
              <h3 className="mt-2 text-[28px] font-semibold leading-[1.1] tracking-[-0.025em] md:text-[34px]">
                {level.title}
              </h3>
              <p className="mt-3 max-w-[40ch] text-[16px] leading-[1.6]" style={{ color: "var(--canvas-muted, #686866)" }}>
                {level.summary}
              </p>
              <p className="mt-4 text-[13.5px] leading-[1.55]" style={{ color: "var(--canvas-muted, #686866)" }}>
                Batch dates and seats are shared on WhatsApp.{" "}
                <a
                  href={GERMAN_CLASSES_PAGE_COPY.whatsappDirectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`font-semibold text-[#151515] underline decoration-[#151515]/25 underline-offset-4 hover:decoration-[#151515] ${focusRing}`}
                >
                  Ask about the next batch
                </a>
              </p>
            </div>

            {teacher ? (
              <motion.article
                initial={reducedMotion ? false : { opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                aria-label={`Teacher: ${teacher.name}`}
                className="mt-10 border-t border-[#151515]/15 pt-6"
              >
                <div className="grid grid-cols-[4.5rem_1fr] items-center gap-4">
                  <TeacherPortrait teacher={teacher} sizes="72px" />
                  <div className="min-w-0">
                    <h3 className="text-[18px] font-semibold leading-tight tracking-[-0.015em]">
                      <Link href={teacherHref(teacher.slug)} className={`hover:underline decoration-[#151515]/30 underline-offset-4 ${focusRing}`}>
                        {teacher.name}
                      </Link>
                    </h3>
                    {teacher.headline ? (
                      <p className="mt-0.5 text-[14px]" style={{ color: "var(--canvas-muted, #686866)" }}>
                        {teacher.headline}
                      </p>
                    ) : null}
                    <p className="sig-tabular mt-1 text-[12.5px]" style={{ color: "var(--canvas-muted, #686866)" }}>
                      {teacher.facts}
                    </p>
                  </div>
                </div>

                {teacher.quote ? (
                  <figure className="mt-5">
                    <blockquote className="text-[17px] font-medium leading-[1.45] tracking-[-0.01em]">
                      “{teacher.quote.text}”
                    </blockquote>
                    <figcaption className="mt-2 text-[13px]" style={{ color: "var(--canvas-muted, #686866)" }}>
                      {teacher.quote.by}
                    </figcaption>
                  </figure>
                ) : null}

                <Link
                  href={teacherHref(teacher.slug)}
                  className={`mt-5 inline-flex min-h-11 items-center gap-2 text-[14px] font-semibold underline decoration-[#151515]/25 underline-offset-4 hover:decoration-[#151515] ${focusRing}`}
                >
                  View teacher profile
                  <ArrowUpRightIcon size={13} />
                </Link>
              </motion.article>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
