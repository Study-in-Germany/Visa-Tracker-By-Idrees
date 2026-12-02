"use client";

import { useEffect, useMemo, useRef } from "react";
import { ensureGsapPlugins, gsap } from "@/app/landing-page/animations/gsap";
import { useReducedMotion } from "../hooks/useReducedMotion";

interface ScrollRevealProps {
  lines: string[];
  className?: string;
  blurStrength?: number;
  startingOpacity?: number;
}

export default function ScrollReveal({
  lines,
  className = "",
  blurStrength = 6,
  startingOpacity = 0.16,
}: ScrollRevealProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();

  const tokenizedLines = useMemo(
    () => lines.map((line) => line.split(/\s+/).filter(Boolean)),
    [lines]
  );

  useEffect(() => {
    if (reducedMotion) return;
    ensureGsapPlugins();

    const container = containerRef.current;
    if (!container) return;

    const words = Array.from(container.querySelectorAll<HTMLElement>("[data-reveal-word]"));
    if (words.length === 0) return;

    const ctx = gsap.context(() => {
      gsap.set(words, {
        opacity: startingOpacity,
        filter: `blur(${blurStrength}px)`,
        y: 8,
      });

      gsap.to(words, {
        opacity: 1,
        filter: "blur(0px)",
        y: 0,
        ease: "power2.out",
        stagger: 0.06,
        scrollTrigger: {
          trigger: container,
          start: "top 78%",
          end: "bottom 50%",
          scrub: 0.65,
        },
      });
    }, container);

    return () => ctx.revert();
  }, [reducedMotion, blurStrength, startingOpacity]);

  return (
    <div ref={containerRef} className={className}>
      {tokenizedLines.map((words, lineIdx) => (
        <p key={lineIdx} className={lineIdx > 0 ? "mt-6 md:mt-8" : undefined}>
          {words.map((word, wordIdx) => (
            <span
              key={`${lineIdx}-${wordIdx}`}
              data-reveal-word
              className="inline-block will-change-[opacity,filter,transform]"
              style={{
                marginRight: wordIdx < words.length - 1 ? "0.28em" : undefined,
              }}
            >
              {word}
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}
