"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { ensureGsapPlugins, gsap, ScrollTrigger } from "@/app/landing-page/animations/gsap";
import { GERMAN_CLASSES_PAGE_COPY, LANDING_PHOTOS } from "../config/landing-content";
import { useReducedMotion } from "../hooks/useReducedMotion";

const STAGES = [
  { level: "A1", phrase: "Hallo!", note: "Your first German words.", photo: LANDING_PHOTOS.germanClassroom, weight: 300, size: "clamp(4.5rem,10vw,8rem)" },
  { level: "A2", phrase: "Wie geht’s?", note: "Everyday conversations.", photo: LANDING_PHOTOS.studentLifeCampus, weight: 450, size: "clamp(5rem,11.5vw,9.5rem)" },
  { level: "B1", phrase: "Ich kann Deutsch sprechen.", note: "Independent communication.", photo: LANDING_PHOTOS.tuebingenAula, weight: 600, size: "clamp(5.5rem,13vw,11rem)" },
  { level: "B2", phrase: "Lass uns darüber sprechen.", note: "Confident, detailed conversations.", photo: LANDING_PHOTOS.humboldtBerlin, weight: 700, size: "clamp(6rem,14.5vw,12.5rem)" },
];

/** A1 → B2 as one scroll-linked path: the rail fills (and un-fills) with scroll; each stage's photo opens as it arrives. */
export default function LanguageJourney() {
  const listRef = useRef<HTMLOListElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  const offered = GERMAN_CLASSES_PAGE_COPY.levels.map((l) => l.level);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const stages = Array.from(list.querySelectorAll<HTMLElement>("[data-stage]"));
    if (reduced) {
      stages.forEach((s) => (s.dataset.passed = "true"));
      if (fillRef.current) fillRef.current.style.transform = "scaleY(1)";
      return;
    }
    ensureGsapPlugins();
    const ctx = gsap.context(() => {
      gsap.fromTo(
        fillRef.current,
        { scaleY: 0 },
        { scaleY: 1, ease: "none", scrollTrigger: { trigger: list, start: "top 55%", end: "bottom 55%", scrub: true } }
      );
      stages.forEach((stage) => {
        ScrollTrigger.create({
          trigger: stage,
          start: "top 55%",
          onEnter: () => (stage.dataset.passed = "true"),
          onLeaveBack: () => (stage.dataset.passed = "false"),
        });
        const frame = stage.querySelector("[data-frame]");
        if (frame)
          gsap.fromTo(
            frame,
            { clipPath: "inset(14% 10% 14% 10%)" },
            { clipPath: "inset(0% 0% 0% 0%)", ease: "none", scrollTrigger: { trigger: frame, start: "top 90%", end: "top 45%", scrub: true } }
          );
      });
    }, list);
    return () => ctx.revert();
  }, [reduced]);

  return (
    <section id="courses" aria-labelledby="journey-heading" className="mt-24 scroll-mt-28 md:mt-32">
      <h2 id="journey-heading" className="max-w-[18ch] text-[clamp(1.9rem,3.4vw,3rem)] font-semibold leading-[1.05] tracking-[-0.03em] text-[#151515]">
        From first words to real conversations.
      </h2>

      <ol ref={listRef} className="relative mt-12 md:mt-16">
        <span aria-hidden="true" className="absolute bottom-0 left-[5px] top-3 w-px bg-[#151515]/15 md:left-1/2" />
        <span
          ref={fillRef}
          aria-hidden="true"
          className="absolute bottom-0 left-[4px] top-3 w-[3px] origin-top bg-[#C83228] md:left-[calc(50%-1px)]"
        />
        {STAGES.map((s, i) => {
          const flip = i % 2 === 1;
          const isOffered = offered.includes(s.level);
          return (
            <li key={s.level} data-stage data-passed="false" className="group/stage relative pb-16 pl-8 last:pb-0 md:grid md:grid-cols-2 md:gap-x-20 md:pb-28 md:pl-0">
              <span
                aria-hidden="true"
                className="absolute left-0 top-[0.7rem] h-[11px] w-[11px] rounded-full border-2 border-[#151515]/30 bg-[#F6F5F3] transition-colors duration-300 group-data-[passed=true]/stage:border-[#C83228] group-data-[passed=true]/stage:bg-[#C83228] md:left-[calc(50%-5px)]"
              />
              <div className={flip ? "md:order-2" : ""}>
                <p className="leading-[0.9] tracking-[-0.05em] text-[#151515]" style={{ fontSize: s.size, fontWeight: s.weight }}>
                  {s.level}
                </p>
                <p className="mt-4 text-[clamp(1.3rem,2.2vw,1.8rem)] font-medium leading-[1.2] tracking-[-0.02em] text-[#151515]">
                  &ldquo;{s.phrase}&rdquo;
                </p>
                <p className="mt-2 text-[15px] text-[#686866]">
                  {s.note}
                  {!isOffered ? <span className="sig-tabular ml-2 text-[12px] font-semibold text-[#C83228]">Next on the roadmap</span> : null}
                </p>
              </div>
              <div className={`mt-6 md:mt-0 ${flip ? "md:order-1" : ""}`}>
                <div data-frame className="relative aspect-[4/3] w-full overflow-hidden rounded-[6px] bg-[#E8E6E1]">
                  <Image src={s.photo.src} alt={s.photo.alt} fill sizes="(max-width: 768px) 90vw, 40vw" className="object-cover object-center" />
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
