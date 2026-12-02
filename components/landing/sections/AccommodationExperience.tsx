"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRightIcon } from "@/app/landing-page/components/LandingIcons";
import ListingCard from "@/components/accommodation/ListingCard";
import type { ListingCardDto } from "@/lib/marketplace";
import MagneticButton from "../animations/MagneticButton";
import { ACCOMMODATION_COPY } from "../config/landing-content";
import { useReducedMotion } from "../hooks/useReducedMotion";

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151515]";

function Arrow({ dir }: { dir: "prev" | "next" }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={dir === "prev" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
    </svg>
  );
}

/**
 * Landing-page accommodation preview. The cards are the portal's own ListingCard fed with the same
 * approved listings (see loadPublicListingPreview), so there is one card design and one source of truth.
 */
export default function AccommodationExperience({
  listings,
  total,
}: {
  listings: ListingCardDto[];
  total: number;
}) {
  const reduced = useReducedMotion();
  const scrollerRef = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  const updateEdges = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    setEdges({
      start: el.scrollLeft <= 4,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4,
    });
  }, []);

  useEffect(() => {
    updateEdges();
    const el = scrollerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateEdges);
    ro.observe(el);
    return () => ro.disconnect();
  }, [updateEdges, listings.length]);

  const page = (dir: 1 | -1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: reduced ? "auto" : "smooth" });
  };

  const hasListings = listings.length > 0;

  return (
    <section
      id="accommodation"
      aria-labelledby="accommodation-heading"
      className="relative overflow-hidden py-20 md:py-28"
      style={{ color: "var(--canvas-fg, #151515)" }}
    >
      <div className="sig-container">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-[640px]">
            <p className="sig-eyebrow" style={{ color: "var(--canvas-muted, #686866)" }}>
              {ACCOMMODATION_COPY.eyebrow}
            </p>
            <h2 id="accommodation-heading" className="sig-section-title mt-4">
              {ACCOMMODATION_COPY.headline}
            </h2>
            <p className="sig-lead mt-5 max-w-[52ch]" style={{ color: "var(--canvas-muted, #686866)" }}>
              {ACCOMMODATION_COPY.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <MagneticButton href={ACCOMMODATION_COPY.primaryCta.href} variant="pill-dark">
              <span>{ACCOMMODATION_COPY.primaryCta.label}</span>
              <ArrowUpRightIcon size={16} className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </MagneticButton>
            <MagneticButton href={ACCOMMODATION_COPY.secondaryCta.href} variant="outline">
              <span>{ACCOMMODATION_COPY.secondaryCta.label}</span>
            </MagneticButton>
          </div>
        </div>

        {/* Listing row header: title and count on the left, browsing controls beside them */}
        <div className="mt-12 flex items-center justify-between gap-4 border-t border-[#151515]/12 pt-5 md:mt-14">
          <h3 className="text-[15px] font-semibold tracking-[-0.01em] md:text-[16px]">
            {ACCOMMODATION_COPY.listHeading}
            {hasListings && total > 0 ? (
              <span className="sig-tabular ml-2 font-normal" style={{ color: "var(--canvas-muted, #686866)" }}>
                {total} {total === 1 ? "place" : "places"}
              </span>
            ) : null}
          </h3>
          {hasListings ? (
            <div className="flex items-center gap-2">
              <Link
                href={ACCOMMODATION_COPY.exploreAll.href}
                className={`mr-1 hidden min-h-11 items-center text-[14px] font-semibold underline decoration-[#151515]/25 underline-offset-4 transition-colors hover:decoration-[#151515] sm:inline-flex ${focusRing}`}
              >
                {ACCOMMODATION_COPY.exploreAll.label}
              </Link>
              {(["prev", "next"] as const).map((dir) => {
                const disabled = dir === "prev" ? edges.start : edges.end;
                return (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => page(dir === "prev" ? -1 : 1)}
                    disabled={disabled}
                    aria-label={dir === "prev" ? "Previous listings" : "Next listings"}
                    aria-controls="accommodation-listings"
                    className={`grid h-11 w-11 place-items-center rounded-full border border-[#151515]/20 text-[#151515] transition-colors hover:border-[#151515] hover:bg-[#151515]/5 disabled:cursor-default disabled:opacity-35 disabled:hover:border-[#151515]/20 disabled:hover:bg-transparent ${focusRing}`}
                  >
                    <Arrow dir={dir} />
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>

      {hasListings ? (
        <div className="sig-light-tokens sig-container mt-6">
          {/* The scroller bleeds to the screen edge on phones; next card stays partly visible. */}
          <ul
            id="accommodation-listings"
            ref={scrollerRef}
            onScroll={updateEdges}
            tabIndex={0}
            role="list"
            aria-label="Accommodation listings. Scroll horizontally to browse."
            className={`-mx-5 flex snap-x snap-mandatory gap-5 overflow-x-auto scroll-smooth px-5 pb-2 [-ms-overflow-style:none] [scrollbar-width:none] md:-mx-9 md:px-9 xl:-mx-14 xl:px-14 [&::-webkit-scrollbar]:hidden ${focusRing} motion-reduce:scroll-auto`}
            style={{ scrollPaddingInline: "1.25rem", overscrollBehaviorX: "contain" }}
          >
            {listings.map((l, i) => (
              <motion.li
                key={l.id}
                initial={reduced ? false : { opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "0px 0px -8% 0px" }}
                transition={{ duration: 0.5, delay: Math.min(i, 4) * 0.06, ease: [0.22, 1, 0.36, 1] }}
                className="w-[72vw] max-w-[320px] shrink-0 snap-start sm:w-[calc((100%-1.25rem)/2)] sm:max-w-none lg:w-[calc((100%-2.5rem)/3)] xl:w-[calc((100%-3.75rem)/4)]"
              >
                <ListingCard l={l} priority={i < 2} />
              </motion.li>
            ))}
          </ul>

          <div className="mt-6 sm:hidden">
            <Link
              href={ACCOMMODATION_COPY.exploreAll.href}
              className={`inline-flex min-h-11 items-center text-[14px] font-semibold underline decoration-[#151515]/25 underline-offset-4 ${focusRing}`}
            >
              {ACCOMMODATION_COPY.exploreAll.label}
            </Link>
          </div>
        </div>
      ) : (
        <div className="sig-container mt-6">
          <p className="max-w-[52ch] text-[15px] leading-[1.6]" style={{ color: "var(--canvas-muted, #686866)" }}>
            No places are listed right now. Be the first to publish a room or apartment for the student community.
          </p>
        </div>
      )}
    </section>
  );
}
