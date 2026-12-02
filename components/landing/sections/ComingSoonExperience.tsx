"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { ensureGsapPlugins, gsap, ScrollTrigger } from "@/app/landing-page/animations/gsap";
import { ArrowUpRightIcon } from "@/app/landing-page/components/LandingIcons";
import WhatsAppBrandIcon from "@/components/whatsapp/WhatsAppBrandIcon";
import MagneticButton from "../animations/MagneticButton";
import { COMING_SOON_COPY } from "../config/landing-content";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { useContinuousCanvas } from "../layout/ContinuousCanvas";

export default function ComingSoonExperience() {
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const darkSentinelRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const { setThemeProgress } = useContinuousCanvas();

  useEffect(() => {
    if (reducedMotion) return;
    ensureGsapPlugins();

    const section = sectionRef.current;
    const track = trackRef.current;
    const sentinel = darkSentinelRef.current;
    if (!section) return;

    const ctx = gsap.context(() => {
      // Horizontally layered editorial drift as user scrolls past
      if (track) {
        gsap.fromTo(
          track,
          { x: 0 },
          {
            x: () => -Math.max(0, track.scrollWidth - window.innerWidth),
            ease: "none",
            scrollTrigger: {
              trigger: track,
              start: "top 85%",
              end: "bottom 45%",
              scrub: 0.6,
              invalidateOnRefresh: true,
            },
          }
        );
      }

      // Smoothly transition shared canvas back to #181818 before the fullscreen footer
      if (sentinel) {
        ScrollTrigger.create({
          trigger: sentinel,
          start: "top 90%",
          end: "bottom 35%",
          scrub: true,
          onUpdate: (self) => {
            setThemeProgress(self.progress);
          },
          onLeave: () => setThemeProgress(1),
          onLeaveBack: () => setThemeProgress(0),
        });
      }
    }, section);

    return () => ctx.revert();
  }, [reducedMotion, setThemeProgress]);

  return (
    <section
      id="coming-soon"
      ref={sectionRef}
      aria-label="Upcoming student experiences"
      className="relative overflow-hidden pt-20 pb-8 md:pt-28 md:pb-10"
      style={{ color: "var(--canvas-fg, #151515)" }}
    >
      <div className="sig-container">
        <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          <div className="max-w-[660px]">
            <p
              className="sig-eyebrow"
              style={{ color: "var(--canvas-muted, #686866)" }}
            >
              {COMING_SOON_COPY.eyebrow}
            </p>
            <h2 className="sig-section-title mt-4">
              {COMING_SOON_COPY.headline}
            </h2>
            <p
              className="sig-lead mt-5 max-w-[44ch]"
              style={{ color: "var(--canvas-muted, #686866)" }}
            >
              {COMING_SOON_COPY.supporting}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <MagneticButton
              href={COMING_SOON_COPY.cta.href}
              external
              variant="pill-accent"
            >
              <span>{COMING_SOON_COPY.cta.label}</span>
              <ArrowUpRightIcon
                size={15}
                className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              />
            </MagneticButton>

            <MagneticButton
              href={COMING_SOON_COPY.supportHref}
              external
              variant="inline-link"
            >
              <WhatsAppBrandIcon size={18} />
              <span>{COMING_SOON_COPY.supportLabel}</span>
              <ArrowUpRightIcon size={14} />
            </MagneticButton>
          </div>
        </div>
      </div>

      {/* Horizontally layered, intentionally cropped editorial panels */}
      <div className="mt-14 w-full overflow-hidden md:mt-16">
        <div
          ref={trackRef}
          className="flex gap-5 pl-[max(1.25rem,calc((100vw-1400px)/2+3.5rem))] pr-5 sm:gap-7 md:pr-14"
          style={{ willChange: "transform" }}
        >
          {COMING_SOON_COPY.items.map((item, idx) => {
            return (
            <article
              key={item.index}
              className="w-[74vw] shrink-0 sm:w-[46vw] md:w-[34vw] lg:w-[27vw]"
              style={{
                marginTop: idx % 2 === 1 ? "28px" : "0px",
              }}
            >
              <div className="relative block aspect-[4/5] w-full overflow-hidden rounded-[10px] bg-[#E5E3DD]">
                <Image
                  src={item.photo.src}
                  alt={item.photo.alt}
                  fill
                  sizes="(max-width: 768px) 74vw, 28vw"
                  className="object-cover object-center opacity-90 transition-transform duration-700 hover:scale-[1.03]"
                />
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      "linear-gradient(180deg, rgba(24,24,24,0.06) 0%, rgba(24,24,24,0.52) 100%)",
                  }}
                />
                <span className="absolute left-3.5 top-3.5 z-10 rounded-full bg-[#F6F5F3]/90 px-3 py-1 text-[11px] font-semibold tracking-[0.04em] text-[#151515]">
                  {item.status}
                </span>
                <div className="absolute bottom-4 left-4 right-4 text-[#F6F5F3]">
                  <span className="sig-tabular text-[11px] font-semibold tracking-[0.08em] text-[#F6F5F3]/75">
                    {item.index}
                  </span>
                  <h3 className="mt-1 text-[20px] font-semibold leading-[1.2] tracking-[-0.015em]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-[1.45] text-[#F6F5F3]/85">
                    {item.note}
                  </p>
                </div>
              </div>
            </article>
            );
          })}
        </div>
      </div>

      {/* Transition sentinel into fullscreen dark footer */}
      <div ref={darkSentinelRef} className="h-10 w-full md:h-16" aria-hidden="true" />
    </section>
  );
}
