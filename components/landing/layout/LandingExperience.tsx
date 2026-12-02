"use client";

import { useEffect, useRef, useState } from "react";
import {
  ensureGsapPlugins,
  gsap,
  refreshScrollTriggersWhenReady,
} from "@/app/landing-page/animations/gsap";
import AccommodationExperience from "../sections/AccommodationExperience";
import ComingSoonExperience from "../sections/ComingSoonExperience";
import ContactExperience from "../sections/ContactExperience";
import FooterExperience from "../sections/FooterExperience";
import GermanClassesExperience, { type TeacherPreviewData } from "../sections/GermanClassesExperience";
import type { ListingCardDto } from "@/lib/marketplace";
import HeroExperience from "../sections/HeroExperience";
import IntroductionReveal from "../sections/IntroductionReveal";
import LanguageTransformation from "../sections/LanguageTransformation";
import ProductEcosystem from "../sections/ProductEcosystem";
import VisaTrackerExperience from "../sections/VisaTrackerExperience";
import ContinuousCanvas from "./ContinuousCanvas";
import LandingNavbar from "./LandingNavbar";
import SmoothScrollProvider, { useSmoothScroll } from "./SmoothScrollProvider";
import { whatsappSupport } from "@/lib/whatsapp";

const TRACKED_SECTION_IDS = [
  "arrival",
  "manifesto",
  "visa-tracker",
  "german-classes",
  "accommodation",
  "ecosystem",
  "contact",
  "footer",
];

/** Arriving from another page with /#section: scroll there once pinned sections have measured their spacing. */
function HashScroller() {
  const { scrollTo } = useSmoothScroll();
  useEffect(() => {
    const go = (immediate: boolean) => {
      const hash = window.location.hash;
      if (!hash || !document.querySelector(hash)) return;
      scrollTo(hash, { offset: 0, immediate });
    };
    const t = window.setTimeout(() => go(true), 450);
    const onHash = () => go(false);
    window.addEventListener("hashchange", onHash);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("hashchange", onHash);
    };
  }, [scrollTo]);
  return null;
}

export default function LandingExperience({
  teachers,
  listings,
  listingTotal,
}: {
  teachers: TeacherPreviewData[];
  listings: ListingCardDto[];
  listingTotal: number;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [activeHref, setActiveHref] = useState("#arrival");

  useEffect(() => {
    ensureGsapPlugins();
    const cancelReadyRefresh = refreshScrollTriggersWhenReady();

    const root = rootRef.current;
    if (!root) return cancelReadyRefresh;

    const ctx = gsap.context(() => {
      TRACKED_SECTION_IDS.forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        gsap.to(el, {
          scrollTrigger: {
            trigger: el,
            start: "top 45%",
            end: "bottom 45%",
            onEnter: () => setActiveHref(`#${id}`),
            onEnterBack: () => setActiveHref(`#${id}`),
          },
        });
      });
    }, root);

    return () => {
      cancelReadyRefresh();
      ctx.revert();
    };
  }, []);

  return (
    <SmoothScrollProvider>
      <ContinuousCanvas>
        <div ref={rootRef} className="relative w-full">
          <a
            href="#landing-main"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-[6px] focus:bg-[#151515] focus:px-4 focus:py-2.5 focus:text-[13px] focus:font-semibold focus:text-[#F6F5F3]"
          >
            Skip to content
          </a>

          <HashScroller />
          <LandingNavbar activeHref={activeHref} mode="landing" />

          <main id="landing-main">
            <HeroExperience />
            <IntroductionReveal />
            <LanguageTransformation />
            <VisaTrackerExperience />
            <GermanClassesExperience teachers={teachers} />
            <AccommodationExperience listings={listings} total={listingTotal} />
            <ProductEcosystem />
            <ComingSoonExperience />
            <ContactExperience whatsappPhone={whatsappSupport.phone} />
          </main>

          <FooterExperience />
        </div>
      </ContinuousCanvas>
    </SmoothScrollProvider>
  );
}
