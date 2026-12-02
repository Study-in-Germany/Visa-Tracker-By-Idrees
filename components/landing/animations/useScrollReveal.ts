"use client";

import { useEffect, type RefObject } from "react";
import { ensureGsapPlugins, gsap, ScrollTrigger } from "@/app/landing-page/animations/gsap";
import { useReducedMotion } from "../hooks/useReducedMotion";

/**
 * Reveals every `[data-reveal]` inside the container as it enters the viewport: a short rise and fade,
 * staggered within each batch of items that arrive together. Content is visible by default and stays so
 * under reduced motion; triggers are reverted on unmount.
 */
export function useScrollReveal(ref: RefObject<HTMLElement>) {
  const reduced = useReducedMotion();

  useEffect(() => {
    const root = ref.current;
    if (!root || reduced) return;
    ensureGsapPlugins();
    const ctx = gsap.context(() => {
      const items = gsap.utils.toArray<HTMLElement>("[data-reveal]", root);
      gsap.set(items, { opacity: 0, y: 22 });
      ScrollTrigger.batch(items, {
        start: "top 92%",
        once: true,
        onEnter: (batch) =>
          gsap.to(batch, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out", stagger: 0.07, overwrite: true, clearProps: "transform" }),
      });
    }, root);
    return () => ctx.revert();
  }, [ref, reduced]);
}
