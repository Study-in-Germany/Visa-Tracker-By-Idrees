"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import Lenis from "lenis";
import { ensureGsapPlugins, gsap, ScrollTrigger } from "@/app/landing-page/animations/gsap";
import { ANIMATION_TIMINGS } from "../config/animation-config";
import { useReducedMotion } from "../hooks/useReducedMotion";

interface SmoothScrollContextValue {
  scrollTo: (
    target: string | number | HTMLElement,
    options?: { offset?: number; duration?: number; immediate?: boolean }
  ) => void;
  getLenis: () => Lenis | null;
}

const SmoothScrollContext = createContext<SmoothScrollContextValue>({
  scrollTo: (target, options) => {
    if (typeof window === "undefined") return;
    if (typeof target === "number") {
      window.scrollTo({ top: target, behavior: options?.immediate ? "auto" : "smooth" });
    } else if (typeof target === "string") {
      const el = document.querySelector(target);
      el?.scrollIntoView({ behavior: options?.immediate ? "auto" : "smooth" });
    } else if (target instanceof HTMLElement) {
      target.scrollIntoView({ behavior: options?.immediate ? "auto" : "smooth" });
    }
  },
  getLenis: () => null,
});

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

// Flags history traversals so native back/forward scroll restoration is left alone.
let traversed = false;
if (typeof window !== "undefined") window.addEventListener("popstate", () => (traversed = true));

export function useSmoothScroll() {
  return useContext(SmoothScrollContext);
}

export default function SmoothScrollProvider({ children }: { children: ReactNode }) {
  const lenisRef = useRef<Lenis | null>(null);
  const reducedMotion = useReducedMotion();

  // A fresh page always opens at the top: runs before paint and before Lenis or any ScrollTrigger is created.
  // ScrollTrigger remembers scroll positions per scroller and would otherwise restore the previous page's offset on refresh.
  useIsoLayoutEffect(() => {
    if (traversed || window.location.hash) {
      traversed = false;
      return;
    }
    window.scrollTo(0, 0);
    ensureGsapPlugins();
    ScrollTrigger.clearScrollMemory();
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    ensureGsapPlugins();

    if (reducedMotion) {
      lenisRef.current = null;
      return;
    }

    const lenis = new Lenis({
      duration: ANIMATION_TIMINGS.lenisDuration,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.5,
      autoRaf: false,
    });

    lenisRef.current = lenis;
    lenis.on("scroll", ScrollTrigger.update);

    const tickerCallback = (time: number) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(tickerCallback);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(tickerCallback);
      lenis.off("scroll", ScrollTrigger.update);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [reducedMotion]);

  const scrollTo = useCallback(
    (
      target: string | number | HTMLElement,
      options?: { offset?: number; duration?: number; immediate?: boolean }
    ) => {
      const lenis = lenisRef.current;
      if (lenis) {
        lenis.scrollTo(target, {
          offset: options?.offset ?? 0,
          duration: options?.immediate ? 0 : (options?.duration ?? ANIMATION_TIMINGS.lenisDuration),
          immediate: options?.immediate ?? false,
        });
        return;
      }

      if (typeof window === "undefined") return;
      if (typeof target === "number") {
        window.scrollTo({
          top: target + (options?.offset ?? 0),
          behavior: reducedMotion || options?.immediate ? "auto" : "smooth",
        });
      } else if (typeof target === "string") {
        const el = document.querySelector(target);
        if (el) {
          const top = el.getBoundingClientRect().top + window.scrollY + (options?.offset ?? 0);
          window.scrollTo({
            top,
            behavior: reducedMotion || options?.immediate ? "auto" : "smooth",
          });
        }
      } else if (target instanceof HTMLElement) {
        const top = target.getBoundingClientRect().top + window.scrollY + (options?.offset ?? 0);
        window.scrollTo({
          top,
          behavior: reducedMotion || options?.immediate ? "auto" : "smooth",
        });
      }
    },
    [reducedMotion]
  );

  const value = useMemo(
    () => ({
      scrollTo,
      getLenis: () => lenisRef.current,
    }),
    [scrollTo]
  );

  return <SmoothScrollContext.Provider value={value}>{children}</SmoothScrollContext.Provider>;
}
