"use client";

import { useEffect, type DependencyList, type RefObject } from "react";
import { ensureGsapPlugins, gsap } from "@/app/landing-page/animations/gsap";
import { useReducedMotion } from "./useReducedMotion";

export function useLandingAnimation(
  scopeRef: RefObject<HTMLElement | null>,
  setup: () => void | (() => void),
  deps: DependencyList = []
) {
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion) return;
    const scope = scopeRef.current;
    if (!scope) return;

    ensureGsapPlugins();
    const ctx = gsap.context(() => {
      setup();
    }, scope);

    return () => {
      ctx.revert();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion, scopeRef, ...deps]);
}
