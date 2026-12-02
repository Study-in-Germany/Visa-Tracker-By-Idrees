"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { ensureGsapPlugins, gsap } from "@/app/landing-page/animations/gsap";
import { ArrowUpRightIcon } from "@/app/landing-page/components/LandingIcons";
import MagneticButton from "../animations/MagneticButton";
import { VISA_TRACKER_COPY } from "../config/landing-content";
import { useReducedMotion } from "../hooks/useReducedMotion";

function StageVisualCue({ id }: { id: string }) {
  if (id === "waiting-list") {
    return (
      <div aria-hidden="true" className="mb-3 flex items-center gap-1">
        <span className="h-1 w-4 rounded-full bg-[#C83228]" />
        <span className="h-1 w-2.5 rounded-full bg-[#F6F5F3]/35" />
        <span className="h-1 w-2.5 rounded-full bg-[#F6F5F3]/20" />
      </div>
    );
  }
  if (id === "document-submission") {
    return (
      <div aria-hidden="true" className="mb-3 flex flex-col gap-1">
        <span className="h-[2px] w-7 bg-[#F6F5F3]/65" />
        <span className="h-[2px] w-5 bg-[#F6F5F3]/40" />
        <span className="h-[2px] w-6 bg-[#F6F5F3]/25" />
      </div>
    );
  }
  if (id === "appointment") {
    return (
      <div aria-hidden="true" className="mb-3 grid w-9 grid-cols-4 gap-1">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((dot) => (
          <span
            key={dot}
            className="h-1.5 w-1.5 rounded-[1px]"
            style={{
              backgroundColor: dot === 5 ? "#C83228" : "rgba(246, 245, 243, 0.28)",
            }}
          />
        ))}
      </div>
    );
  }
  return (
    <div aria-hidden="true" className="mb-3 flex items-center gap-1.5">
      <span className="h-3.5 w-3 rounded-[2px] border border-[#F6F5F3]/55" />
      <span className="h-1.5 w-1.5 rounded-full bg-[#F6F5F3]/75" />
    </div>
  );
}

function CapabilityFragmentVisual({
  fragment,
}: {
  fragment: (typeof VISA_TRACKER_COPY.capabilityFragments)[number];
}) {
  if (fragment.kind === "screen-crop" && "asset" in fragment) {
    return (
      <div className="relative h-11 w-16 shrink-0 overflow-hidden rounded-[4px] border border-[#151515]/10 bg-[#EAE8E3]">
        <Image
          src={fragment.asset.src}
          alt={fragment.asset.alt}
          fill
          sizes="80px"
          className="object-cover object-top"
        />
      </div>
    );
  }

  if (fragment.kind === "mini-chart") {
    return (
      <div
        aria-hidden="true"
        className="flex h-11 w-14 shrink-0 items-end justify-between rounded-[4px] border border-[#151515]/10 bg-[#EAE8E3] px-2 py-2"
      >
        {[38, 62, 48, 82, 68].map((h, i) => (
          <span
            key={i}
            className="w-1.5 rounded-[1px]"
            style={{
              height: `${h}%`,
              backgroundColor: i === 3 ? "#C83228" : "#151515",
              opacity: i === 3 ? 1 : 0.4 + i * 0.12,
            }}
          />
        ))}
      </div>
    );
  }

  if (fragment.kind === "mini-calendar") {
    return (
      <div
        aria-hidden="true"
        className="grid h-11 w-12 shrink-0 grid-cols-3 gap-1 rounded-[4px] border border-[#151515]/10 bg-[#EAE8E3] p-2"
      >
        {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((cell) => (
          <span
            key={cell}
            className="rounded-[1px]"
            style={{
              backgroundColor: cell === 4 ? "#C83228" : "rgba(21, 21, 21, 0.22)",
            }}
          />
        ))}
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="flex h-11 w-14 shrink-0 items-center justify-center gap-1 rounded-[4px] border border-[#151515]/10 bg-[#EAE8E3] px-2"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-[#151515]" />
      <span className="h-[1px] w-2 bg-[#151515]/40" />
      <span className="h-1.5 w-1.5 rounded-full bg-[#151515]" />
      <span className="h-[1px] w-2 bg-[#151515]/40" />
      <span className="h-2 w-2 rounded-full bg-[#C83228]" />
    </div>
  );
}

export default function VisaTrackerExperience() {
  const sectionRef = useRef<HTMLElement>(null);
  const journeyWrapRef = useRef<HTMLDivElement>(null);
  const journeyLineRef = useRef<HTMLDivElement>(null);
  const stagePinRef = useRef<HTMLDivElement>(null);
  const centralPreviewRef = useRef<HTMLDivElement>(null);
  const statementRef = useRef<HTMLDivElement>(null);
  const ctaWrapRef = useRef<HTMLDivElement>(null);
  const midgroundRefs = useRef<(HTMLDivElement | null)[]>([]);
  const fragmentRefs = useRef<(HTMLDivElement | null)[]>([]);
  const mobileMediaRef = useRef<HTMLDivElement>(null);
  const mobileCopyRef = useRef<HTMLDivElement>(null);

  const [activeViewIdx, setActiveViewIdx] = useState(0);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    ensureGsapPlugins();

    const section = sectionRef.current;
    const journeyWrap = journeyWrapRef.current;
    const journeyLine = journeyLineRef.current;
    const stagePin = stagePinRef.current;
    const centralPreview = centralPreviewRef.current;
    const statement = statementRef.current;
    const ctaWrap = ctaWrapRef.current;

    if (!section) return;

    const mm = gsap.matchMedia();

    // Act 1: Living horizontal journey animation (all viewports)
    if (journeyWrap && journeyLine) {
      mm.add("(min-width: 1px)", () => {
        const nodes = journeyWrap.querySelectorAll<HTMLElement>("[data-living-stage]");
        gsap.set(journeyLine, { scaleX: 0, transformOrigin: "left center" });
        gsap.set(nodes, { opacity: 0.22, y: 12 });

        const pathTl = gsap.timeline({
          scrollTrigger: {
            trigger: journeyWrap,
            start: "top 78%",
            end: "top 34%",
            scrub: 0.65,
          },
        });

        pathTl
          .to(journeyLine, { scaleX: 1, ease: "none", duration: 1 }, 0)
          .to(
            nodes,
            {
              opacity: 1,
              y: 0,
              stagger: 0.2,
              ease: "power2.out",
              duration: 0.35,
            },
            0.08
          );
      });
    }

    // Act 2: ParentSquare-inspired pinned spatial transition (Desktop >= 1024px).
    // The central preview is ONE persistent element: it scales and travels from the
    // large showcase position to a measured slot below the heading. It never fades.
    if (stagePin && centralPreview && statement && ctaWrap) {
      mm.add("(min-width: 1024px)", () => {
        const midgrounds = midgroundRefs.current.filter((el): el is HTMLDivElement => Boolean(el));
        const fragments = fragmentRefs.current.filter((el): el is HTMLDivElement => Boolean(el));

        // Fragments start tucked toward the centre (behind the preview), blurred.
        const initialFragmentOffsets = [
          { x: 140, y: 80 },
          { x: -140, y: 85 },
          { x: 160, y: 0 },
          { x: -160, y: 0 },
          { x: 115, y: -90 },
          { x: -115, y: -90 },
        ];
        const midgroundExitOffsets = [
          { x: -140, y: -60 },
          { x: 140, y: -50 },
          { x: -130, y: 65 },
          { x: 130, y: 70 },
        ];

        // Destination derived from the actual layout (untransformed offset sizes).
        const measure = () => {
          const stageH = stagePin.clientHeight;
          const stageW = stagePin.clientWidth;
          const pw = centralPreview.offsetWidth || 1;
          const ph = centralPreview.offsetHeight || 1;
          const slotTop = statement.offsetTop + statement.offsetHeight + 28;
          const slotBottom = ctaWrap.offsetTop - 24;
          const availH = Math.max(slotBottom - slotTop, 1);
          const availW = Math.max(stageW - 2 * 300, 1);
          const s = Math.max(Math.min(0.62, availH / ph, availW / pw), 0.3);
          const slotCenter = slotTop + Math.max(availH - ph * s, 0) / 2 + (ph * s) / 2;
          return { scale: s, y: slotCenter - stageH / 2 };
        };

        gsap.set(centralPreview, { xPercent: -50, yPercent: -50, scale: 1, y: 0, opacity: 1 });
        gsap.set(ctaWrap, { xPercent: -50 });
        midgrounds.forEach((el) => gsap.set(el, { x: 0, y: 0, opacity: 1, filter: "blur(0px)" }));

        if (reducedMotion) {
          // Static, final composition: no scroll-linked motion.
          const end = measure();
          gsap.set(centralPreview, { scale: end.scale, y: end.y });
          gsap.set(statement, { opacity: 1, y: 0, filter: "blur(0px)" });
          gsap.set(ctaWrap, { opacity: 1, y: 0 });
          gsap.set(fragments, { x: 0, y: 0, scale: 1, opacity: 1, filter: "blur(0px)" });
          gsap.set(midgrounds, { opacity: 0 });
          return;
        }

        gsap.set(statement, { opacity: 0, y: 48, filter: "blur(10px)" });
        gsap.set(ctaWrap, { opacity: 0, y: 20 });
        fragments.forEach((el, idx) => {
          const offset = initialFragmentOffsets[idx] || { x: 0, y: 0 };
          gsap.set(el, { x: offset.x, y: offset.y, scale: 0.82, opacity: 0, filter: "blur(10px)" });
        });

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: stagePin,
            start: "top top",
            end: "+=200%",
            pin: true,
            scrub: 0.8,
            anticipatePin: 1,
            invalidateOnRefresh: true,
          },
          defaults: { ease: "none" },
        });

        // One continuous move of the same element: scale + travel to the measured slot.
        tl.to(
          centralPreview,
          {
            scale: () => measure().scale,
            y: () => measure().y,
            duration: 0.56,
            ease: "power2.inOut",
          },
          0.08
        );

        // Secondary tags drift out of focus and clear the stage.
        midgrounds.forEach((el, idx) => {
          const exit = midgroundExitOffsets[idx] || { x: 0, y: -40 };
          tl.to(
            el,
            { x: exit.x, y: exit.y, opacity: 0, filter: "blur(5px)", duration: 0.34, ease: "power2.out" },
            0.08
          );
        });

        // Feature cards emerge from behind the preview, blurred, then settle sharp.
        fragments.forEach((el, idx) => {
          tl.to(
            el,
            { x: 0, y: 0, scale: 1, opacity: 1, filter: "blur(0px)", duration: 0.5, ease: "power2.out" },
            0.2 + idx * 0.03
          );
        });

        // Heading rises into the space the shrinking preview has vacated.
        tl.to(
          statement,
          { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.34, ease: "power2.out" },
          0.38
        );

        tl.to(ctaWrap, { opacity: 1, y: 0, duration: 0.2, ease: "power2.out" }, 0.74);
        tl.to({}, { duration: 0.06 }, 0.94); // short settled hold
      });
    }

    // Tablet & mobile (< 1024px): preview stays visible and eases back slightly
    // while the closing copy comes into focus. Never hidden.
    const mobileMedia = mobileMediaRef.current;
    const mobileCopy = mobileCopyRef.current;
    if (mobileMedia && mobileCopy && !reducedMotion) {
      mm.add("(max-width: 1023px)", () => {
        gsap.fromTo(
          mobileMedia,
          { scale: 1, transformOrigin: "50% 0%" },
          {
            scale: 0.92,
            ease: "none",
            scrollTrigger: { trigger: mobileMedia, start: "top 30%", end: "bottom top", scrub: 0.6 },
          }
        );
        gsap.fromTo(
          mobileCopy,
          { y: 28, opacity: 0.35, filter: "blur(6px)" },
          {
            y: 0,
            opacity: 1,
            filter: "blur(0px)",
            ease: "power2.out",
            scrollTrigger: { trigger: mobileCopy, start: "top 92%", end: "top 55%", scrub: 0.6 },
          }
        );
      });
    }

    return () => mm.revert();
  }, [reducedMotion]);

  const activeView = VISA_TRACKER_COPY.views[activeViewIdx] || VISA_TRACKER_COPY.views[0];

  return (
    <section
      id="visa-tracker"
      ref={sectionRef}
      aria-label="Visa tracker living journey and product showcase"
      className="relative pt-20 pb-12 text-[#F6F5F3] md:pt-28"
    >
      {/* ACT 1: Editorial introduction & living horizontal journey */}
      <div className="sig-container">
        <div className="mx-auto max-w-[720px] text-center">
          <p className="sig-eyebrow text-[#A5A5A5]">{VISA_TRACKER_COPY.eyebrow}</p>
          <h2 className="sig-section-title mt-4 text-[#F6F5F3]">
            {VISA_TRACKER_COPY.headline}
          </h2>
          <p className="sig-lead mx-auto mt-5 max-w-[44ch] text-[#A5A5A5]">
            {VISA_TRACKER_COPY.description}
          </p>
        </div>

        {/* Horizontally distributed living path evolving into the product */}
        <div
          ref={journeyWrapRef}
          className="relative mx-auto mt-14 max-w-[1040px] pb-6 md:mt-18"
        >
          {/* Living path track */}
          <div className="relative hidden md:block">
            <div className="flex items-center">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#C83228] ring-4 ring-[#C83228]/20"
              />
              <div className="relative h-[1px] flex-1 bg-[#F6F5F3]/14">
                <div
                  ref={journeyLineRef}
                  className="absolute inset-0 bg-[#F6F5F3]/75"
                  style={{ willChange: "transform" }}
                />
              </div>
            </div>
          </div>

          <ol className="mt-6 grid grid-cols-2 gap-6 sm:gap-8 md:mt-5 md:grid-cols-4">
            {VISA_TRACKER_COPY.journeyStages.map((stage) => (
              <li key={stage.id} data-living-stage className="flex flex-col items-start">
                <StageVisualCue id={stage.id} />
                <span className="text-[15px] font-semibold tracking-[-0.01em] text-[#F6F5F3] md:text-[16px]">
                  {stage.label}
                </span>
                <span className="mt-0.5 text-[12.5px] text-[#A5A5A5]">
                  {stage.cue}
                </span>
              </li>
            ))}
          </ol>

          {/* Subtle vertical lead into central product showcase */}
          <div aria-hidden="true" className="mt-10 flex justify-center md:mt-12">
            <span className="block h-10 w-[1px] bg-gradient-to-b from-[#F6F5F3]/45 to-transparent" />
          </div>
        </div>
      </div>

      {/* ACT 2 (Desktop >= 1024px): Pinned ParentSquare-inspired depth-of-field parallax showcase */}
      <div
        ref={stagePinRef}
        className="relative hidden h-[100svh] w-full items-center justify-center overflow-hidden lg:flex"
      >
        {/* Background depth layer: Editorial statement + 6 organically positioned fragments */}
        <div className="pointer-events-none absolute inset-0 z-[1]">
          <div
            ref={statementRef}
            className="absolute inset-x-0 top-[8vh] mx-auto max-w-[620px] px-6 text-center"
            style={{ willChange: "transform, opacity, filter" }}
          >
            <p className="sig-eyebrow mb-4 text-[#A5A5A5]">{VISA_TRACKER_COPY.eyebrow}</p>
            <h3 className="text-[clamp(2.25rem,4.1vw,3.6rem)] font-semibold leading-[1.06] tracking-[-0.03em] text-[#F6F5F3]">
              {VISA_TRACKER_COPY.closingStatement}
            </h3>
            <p className="mt-4 text-[13px] text-[#A5A5A5]">
              {VISA_TRACKER_COPY.disclaimer}
            </p>
          </div>

          {/* 6 organically arranged capability fragments */}
          {VISA_TRACKER_COPY.capabilityFragments.map((frag, idx) => (
            <div
              key={frag.id}
              ref={(el) => {
                fragmentRefs.current[idx] = el;
              }}
              className={`absolute flex items-center gap-3 rounded-[8px] border border-[#F6F5F3]/16 bg-[#F6F5F3]/[0.96] p-2.5 pr-4 text-[#151515] shadow-lg ${frag.posClass}`}
              style={{ willChange: "transform, opacity, filter" }}
            >
              <CapabilityFragmentVisual fragment={frag} />
              <div className="min-w-0 text-left">
                <p className="whitespace-nowrap text-[13px] font-semibold leading-tight text-[#151515]">
                  {frag.label}
                </p>
                <p className="mt-0.5 whitespace-nowrap text-[11.5px] text-[#686866]">
                  {frag.detail}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Midground depth layer: Restrained contextual labels flanking initial preview */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[6]">
          {VISA_TRACKER_COPY.midgroundTags.map((tag, idx) => (
            <div
              key={tag.label}
              ref={(el) => {
                midgroundRefs.current[idx] = el;
              }}
              className={`absolute hidden rounded-[6px] border border-[#F6F5F3]/14 bg-[#222222]/92 px-3.5 py-2 text-[12.5px] font-medium tracking-[-0.01em] text-[#F6F5F3] shadow-sm xl:block ${tag.posClass}`}
              style={{ willChange: "transform, opacity, filter" }}
            >
              {tag.label}
            </div>
          ))}
        </div>

        {/* Foreground depth layer: Central sharp Visa Tracker preview (never blurred!) */}
        <div
          ref={centralPreviewRef}
          className="absolute left-1/2 top-1/2 z-[12] w-[72vw] max-w-[820px]"
          style={{ willChange: "transform, opacity" }}
        >
          <p className="mb-3 text-center text-[13px] font-semibold tracking-[-0.01em] text-[#F6F5F3]">
            Visa Tracker
            <span className="ml-2 font-normal text-[#A5A5A5]">Community-reported timelines · Islamabad &amp; Karachi</span>
          </p>
          <div
            role="tablist"
            aria-label="Visa Tracker views"
            className="mb-4 flex items-center justify-center gap-2"
          >
            {VISA_TRACKER_COPY.views.map((view, idx) => {
              const selected = activeViewIdx === idx;
              return (
                <button
                  key={view.key}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  onClick={() => setActiveViewIdx(idx)}
                  className="rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F6F5F3]"
                  style={{
                    backgroundColor: selected ? "#F6F5F3" : "rgba(246, 245, 243, 0.08)",
                    color: selected ? "#151515" : "#A5A5A5",
                  }}
                >
                  {view.label}
                </button>
              );
            })}
          </div>

          <div className="overflow-hidden rounded-[10px] bg-[#101010] shadow-2xl ring-1 ring-[#F6F5F3]/16">
            <div className="relative aspect-[16/10] w-full overflow-hidden">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeView.key}
                  initial={reducedMotion ? false : { opacity: 0.45 }}
                  animate={{ opacity: 1 }}
                  exit={reducedMotion ? undefined : { opacity: 0.45 }}
                  transition={{ duration: 0.25, ease: "easeOut" }}
                  className="relative h-full w-full"
                >
                  <Image
                    src={activeView.asset.src}
                    alt={activeView.asset.alt}
                    fill
                    sizes="820px"
                    className="object-cover object-top"
                  />
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          <p className="mt-3 text-center text-[12.5px] text-[#A5A5A5]">
            {activeView.caption}
          </p>
        </div>

        {/* Final centered pill CTA emerging naturally in Phase D */}
        <div
          ref={ctaWrapRef}
          className="absolute bottom-[5vh] left-1/2 z-[15]"
          style={{ willChange: "transform, opacity" }}
        >
          <MagneticButton href={VISA_TRACKER_COPY.cta.href} variant="pill-light">
            <span>{VISA_TRACKER_COPY.cta.label}</span>
            <ArrowUpRightIcon
              size={16}
              className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            />
          </MagneticButton>
        </div>
      </div>

      {/* Responsive Mobile & Tablet (< 1024px) streamlined presentation */}
      <div className="sig-container mt-8 lg:hidden">
        <div ref={mobileMediaRef}>
        <div
          role="tablist"
          aria-label="Visa Tracker views"
          className="mb-4 flex flex-wrap items-center justify-center gap-2"
        >
          {VISA_TRACKER_COPY.views.map((view, idx) => {
            const selected = activeViewIdx === idx;
            return (
              <button
                key={view.key}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() => setActiveViewIdx(idx)}
                className="rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors"
                style={{
                  backgroundColor: selected ? "#F6F5F3" : "rgba(246, 245, 243, 0.08)",
                  color: selected ? "#151515" : "#A5A5A5",
                }}
              >
                {view.label}
              </button>
            );
          })}
        </div>

        <div className="overflow-hidden rounded-[10px] bg-[#101010] ring-1 ring-[#F6F5F3]/14">
          <div className="relative aspect-[16/10] w-full overflow-hidden">
            <Image
              src={activeView.asset.src}
              alt={activeView.asset.alt}
              fill
              sizes="100vw"
              className="object-cover object-top"
            />
          </div>
        </div>

        <p className="mt-3 text-center text-[12.5px] text-[#A5A5A5]">
          {activeView.caption}
        </p>
        </div>

        <div ref={mobileCopyRef} className="mt-12 text-center">
          <h3 className="text-[28px] font-semibold leading-[1.12] tracking-[-0.025em] text-[#F6F5F3]">
            {VISA_TRACKER_COPY.closingStatement}
          </h3>
          <div className="mt-6 grid grid-cols-1 gap-3 text-left sm:grid-cols-2">
            {VISA_TRACKER_COPY.capabilityFragments.slice(0, 4).map((frag) => (
              <div
                key={frag.id}
                className="flex items-center gap-3 rounded-[8px] border border-[#F6F5F3]/14 bg-[#F6F5F3]/[0.96] p-2.5 text-[#151515]"
              >
                <CapabilityFragmentVisual fragment={frag} />
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#151515]">{frag.label}</p>
                  <p className="text-[11.5px] text-[#686866]">{frag.detail}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-10 flex justify-center">
            <MagneticButton href={VISA_TRACKER_COPY.cta.href} variant="pill-light">
              <span>{VISA_TRACKER_COPY.cta.label}</span>
              <ArrowUpRightIcon size={16} />
            </MagneticButton>
          </div>
        </div>
      </div>
    </section>
  );
}
