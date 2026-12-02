"use client";

import { useEffect, useState, type RefObject } from "react";
import { ensureGsapPlugins, ScrollTrigger } from "@/app/landing-page/animations/gsap";

export function useScrollProgress(targetRef: RefObject<HTMLElement | null>, disabled = false): number {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (disabled) return;
    const el = targetRef.current;
    if (!el) return;

    ensureGsapPlugins();
    const st = ScrollTrigger.create({
      trigger: el,
      start: "top bottom",
      end: "bottom top",
      onUpdate: (self) => {
        setProgress(self.progress);
      },
    });

    return () => {
      st.kill();
    };
  }, [targetRef, disabled]);

  return progress;
}
