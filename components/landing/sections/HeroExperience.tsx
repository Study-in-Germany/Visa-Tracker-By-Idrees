"use client";

import { useEffect, useRef } from "react";
import { ensureGsapPlugins, gsap } from "@/app/landing-page/animations/gsap";
import { ArrowRightIcon } from "@/app/landing-page/components/LandingIcons";
import DriftWall from "../animations/DriftWall";
import FloatingObjects from "../animations/FloatingObjects";
import MagneticButton from "../animations/MagneticButton";
import { DRIFT_WALL_ITEMS, HERO_COPY } from "../config/landing-content";
import { useReducedMotion } from "../hooks/useReducedMotion";

export default function HeroExperience() {
  const sectionRef = useRef<HTMLElement>(null);
  const headlineBlockRef = useRef<HTMLDivElement>(null);
  const wallWrapRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion) return;
    ensureGsapPlugins();

    const section = sectionRef.current;
    const headlineBlock = headlineBlockRef.current;
    const wallWrap = wallWrapRef.current;
    if (!section || !headlineBlock) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        headlineBlock.querySelectorAll("[data-hero-stagger]"),
        { opacity: 0, y: 20 },
        {
          opacity: 1,
          y: 0,
          duration: 0.9,
          stagger: 0.08,
          ease: "power3.out",
          clearProps: "transform",
        }
      );

      // Scroll-scrubbed exit choreography: staggered depth-based drift toward left edge
      const exitTl = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: "top top",
          end: "bottom top",
          scrub: 0.75,
        },
      });

      exitTl.to(
        headlineBlock,
        {
          y: -54,
          opacity: 0.2,
          ease: "none",
          duration: 1,
        },
        0
      );

      if (wallWrap) {
        exitTl.to(
          wallWrap,
          {
            x: 36,
            y: -28,
            opacity: 0.45,
            ease: "none",
            duration: 1,
          },
          0
        );
      }
    }, section);

    return () => ctx.revert();
  }, [reducedMotion]);

  return (
    <section
      id="arrival"
      ref={sectionRef}
      aria-label="Study in Germany by Idrees introduction"
      className="relative flex min-h-[100svh] w-full flex-col justify-center overflow-hidden pt-28 pb-14 md:pt-24 md:pb-20"
    >
      {/* Right 30-35% exclusive zone: photographic Drift Wall */}
      <div
        ref={wallWrapRef}
        className="pointer-events-none absolute right-[-11%] top-[-6%] z-[1] hidden h-[112%] w-[47vw] max-w-[690px] md:block lg:right-[-8%] lg:w-[42vw]"
        style={{ willChange: "transform, opacity" }}
      >
        <DriftWall
          items={DRIFT_WALL_ITEMS}
          columns={4}
          tileWidth={176}
          tileHeight={122}
          gap={14}
          radius={10}
          tilt={14}
          turn={-16}
          roll={-3}
          speed={22}
          direction="up"
          variance={0.35}
          parallax={0.42}
          className="h-full w-full"
        />
      </div>

      {/* Left 25-30% exclusive zone: miniature sculptural floating educational objects */}
      <FloatingObjects />

      {/* Center focal zone: dominant editorial headline & CTAs */}
      <div className="sig-container relative z-[8] flex flex-col items-center text-center">
        <div
          ref={headlineBlockRef}
          className="mx-auto mt-10 flex max-w-[740px] flex-col items-center md:mt-0"
          style={{ willChange: "transform, opacity" }}
        >
          <p data-hero-stagger className="sig-eyebrow text-[#686866]">
            {HERO_COPY.eyebrow}
          </p>

          <h1 data-hero-stagger className="sig-hero-title mt-5 text-[#151515]">
            <span className="block">{HERO_COPY.headlineLineOne}</span>
            <span className="block">{HERO_COPY.headlineLineTwo}</span>
          </h1>

          <p data-hero-stagger className="sig-lead mt-6 max-w-[44ch] text-[#686866]">
            {HERO_COPY.supporting}
          </p>

          <div
            data-hero-stagger
            className="mt-8 flex flex-wrap items-center justify-center gap-2.5 sm:mt-9 sm:gap-4"
          >
            <MagneticButton href={HERO_COPY.primaryCta.href} variant="pill-dark">
              <span>{HERO_COPY.primaryCta.label}</span>
              <ArrowRightIcon size={15} />
            </MagneticButton>

            <MagneticButton href={HERO_COPY.secondaryCta.href} variant="outline">
              <span>{HERO_COPY.secondaryCta.label}</span>
              <ArrowRightIcon size={15} />
            </MagneticButton>
          </div>
        </div>

        {/* Compact mobile Drift Wall composition below CTAs */}
        <div className="mt-10 w-full max-w-[440px] md:hidden">
          <div className="relative h-[196px] w-full overflow-hidden rounded-[12px]">
            <DriftWall
              items={DRIFT_WALL_ITEMS}
              columns={3}
              tileWidth={128}
              tileHeight={88}
              gap={10}
              radius={8}
              tilt={10}
              turn={-8}
              roll={0}
              speed={18}
              direction="up"
              parallax={0}
              compact
              className="h-full w-full"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
