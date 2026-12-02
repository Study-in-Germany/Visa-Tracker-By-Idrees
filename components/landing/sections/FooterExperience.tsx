"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { ensureGsapPlugins, gsap } from "@/app/landing-page/animations/gsap";
import { ArrowUpRightIcon } from "@/app/landing-page/components/LandingIcons";
import WhatsAppBrandIcon from "@/components/whatsapp/WhatsAppBrandIcon";
import MagneticButton from "../animations/MagneticButton";
import { FOOTER_COPY, LANDING_PHOTOS } from "../config/landing-content";
import { useReducedMotion } from "../hooks/useReducedMotion";

const LANTERN_MASK =
  "radial-gradient(circle 260px at var(--mx, 72%) var(--my, 38%), #000 0%, rgba(0,0,0,0.55) 45%, transparent 100%)";

const linkClass = "text-[#D8D7D3] transition-colors hover:text-[#F6F5F3] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F6F5F3]";

export default function FooterExperience() {
  const footerRef = useRef<HTMLElement>(null);
  const bgRef = useRef<HTMLDivElement>(null);
  const lanternRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLSpanElement>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    ensureGsapPlugins();
    const footer = footerRef.current;
    const bg = bgRef.current;
    const lantern = lanternRef.current;
    const rail = railRef.current;
    const line = lineRef.current;
    if (!footer) return;

    const onMove = (e: PointerEvent) => {
      if (!lantern || e.pointerType === "touch") return;
      const r = footer.getBoundingClientRect();
      const vars = { "--mx": `${e.clientX - r.left}px`, "--my": `${e.clientY - r.top}px` };
      if (reducedMotion) gsap.set(lantern, vars);
      else gsap.to(lantern, { ...vars, duration: 0.7, ease: "power3.out", overwrite: "auto" });
    };
    footer.addEventListener("pointermove", onMove, { passive: true });

    const ctx = gsap.context(() => {
      if (reducedMotion) return;
      if (bg) {
        gsap.fromTo(
          bg,
          { scale: 1.09, yPercent: -6 },
          { scale: 1, yPercent: 0, ease: "none", scrollTrigger: { trigger: footer, start: "top bottom", end: "bottom bottom", scrub: 0.7 } }
        );
      }
      if (rail && line) {
        gsap.fromTo(
          line,
          { scaleX: 0, scaleY: 0 },
          { scaleX: 1, scaleY: 1, ease: "none", scrollTrigger: { trigger: rail, start: "top 88%", end: "top 45%", scrub: 0.6 } }
        );
      }
    }, footer);

    return () => {
      footer.removeEventListener("pointermove", onMove);
      ctx.revert();
    };
  }, [reducedMotion]);

  const photo = LANDING_PHOTOS.berlinEveningFooter;

  return (
    <footer
      id="footer"
      ref={footerRef}
      aria-label="Closing scene and navigation"
      className="relative flex w-full flex-col justify-between overflow-hidden bg-[#141414] pt-20 pb-6 text-[#F6F5F3] md:min-h-[100svh] md:pt-32 md:pb-10"
    >
      <div ref={bgRef} aria-hidden="true" className="pointer-events-none absolute inset-0 z-0" style={{ willChange: "transform" }}>
        <Image src={photo.src} alt="" fill sizes="100vw" className="object-cover object-center opacity-[0.22]" />
        <div className="absolute inset-0 bg-[#141414]/60" />
      </div>

      {/* Lantern: the city lights up where the cursor is */}
      <div
        ref={lanternRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1]"
        style={{ WebkitMaskImage: LANTERN_MASK, maskImage: LANTERN_MASK }}
      >
        <Image src={photo.src} alt="" fill sizes="100vw" className="object-cover object-center opacity-[0.95]" />
      </div>

      <div className="sig-container relative z-10 flex flex-1 flex-col justify-between gap-10 md:gap-14">
        {/* Identity + secondary links */}
        <div className="flex flex-col gap-7 md:flex-row md:items-start md:justify-between md:gap-10">
          <div>
            <Link href="/" className="inline-flex items-center gap-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F6F5F3]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/icon-192.png" alt="" width={56} height={56} className="h-12 w-12 shrink-0 rounded-full md:h-14 md:w-14" />
              <span className="flex flex-col">
                <span className="text-[clamp(1.6rem,2.8vw,2.4rem)] font-semibold leading-[1.05] tracking-[-0.03em]">Study in Germany</span>
                <span className="mt-1 text-[14px] font-normal text-[#A5A5A5]">by Idress</span>
              </span>
            </Link>
            <div className="mt-5 md:mt-8">
              <MagneticButton href={FOOTER_COPY.cta.href} variant="pill-light">
                <span>{FOOTER_COPY.cta.label}</span>
                <ArrowUpRightIcon size={15} />
              </MagneticButton>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:gap-14">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A5A5A5]">Community</p>
              <ul className="mt-4 space-y-2.5 text-[14px]">
                {FOOTER_COPY.communityLinks.map((item) => (
                  <li key={item.label}>
                    <a href={item.href} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-1 ${linkClass}`}>
                      {item.label.startsWith("WhatsApp") && <WhatsAppBrandIcon size={14} />}
                      <span>{item.label}</span>
                      <ArrowUpRightIcon size={12} />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A5A5A5]">Legal</p>
              <ul className="mt-4 space-y-2.5 text-[14px]">
                {FOOTER_COPY.legalLinks.map((item) => (
                  <li key={item.label}>
                    <Link href={item.href} className={linkClass}>
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Route: the platform as a line of stops */}
        <nav aria-label="Platform">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A5A5A5]">Platform</p>
          <div ref={railRef} className="relative mt-6">
            <span
              ref={lineRef}
              aria-hidden="true"
              className="absolute bg-[#F6F5F3]/35 max-lg:hidden lg:left-0 lg:right-0 lg:top-[5px] lg:h-px lg:origin-left"
            />
            <ul className="grid grid-cols-2 gap-x-5 gap-y-5 sm:grid-cols-3 lg:grid-cols-6 lg:gap-6">
              {FOOTER_COPY.navigationLinks.map((item, i) => {
                const inner = (
                  <>
                    <span aria-hidden="true" className="absolute h-[11px] w-[11px] rounded-full border border-[#F6F5F3] bg-[#141414] transition-colors group-hover:bg-[#F6F5F3] max-lg:left-0 max-lg:-top-[6px] lg:left-0 lg:top-0" />
                    <span className="sig-tabular block text-[11px] font-semibold tracking-[0.1em] text-[#A5A5A5] lg:mt-0">{String(i + 1).padStart(2, "0")}</span>
                    <span className="mt-1 inline-flex items-center gap-1.5 text-[clamp(1.05rem,1.5vw,1.3rem)] font-medium tracking-[-0.01em]">
                      {item.label}
                      {item.external && <ArrowUpRightIcon size={13} />}
                    </span>
                  </>
                );
                const cls = `group block lg:relative lg:pt-6 ${linkClass}`;
                return (
                  <li key={item.label} className="relative max-lg:border-t max-lg:border-[#F6F5F3]/25 max-lg:pt-3">
                    {item.external ? (
                      <a href={item.href} target="_blank" rel="noopener noreferrer" className={cls}>
                        {inner}
                      </a>
                    ) : (
                      <Link href={item.href} className={cls}>
                        {inner}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>

        {/* Statement + colophon */}
        <div>
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
            <p className="m-0 pb-[0.1em] text-[clamp(2.6rem,8.6vw,9rem)] font-bold leading-[1] tracking-[-0.04em] text-[#F6F5F3]">
              {FOOTER_COPY.statement}
            </p>
            <p
              lang="de"
              className="m-0 pb-2 text-[clamp(1rem,1.6vw,1.4rem)] font-medium text-[#A5A5A5]"
              style={{ fontFamily: "var(--font-landing-square), monospace" }}
            >
              {FOOTER_COPY.germanStatement}
            </p>
          </div>

          <div className="mt-5 flex items-center justify-center border-t border-[#F6F5F3]/12 pt-5 text-center">
            <span className="text-[12.5px] font-medium tracking-[0.06em] text-[#A5A5A5]" style={{ fontFamily: "var(--font-landing-square), monospace" }}>
              {FOOTER_COPY.copyright}
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
