"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ensureGsapPlugins, gsap } from "@/app/landing-page/animations/gsap";
import { useReducedMotion } from "../hooks/useReducedMotion";

interface ImageMaskRevealProps {
  children: ReactNode;
  direction?: "up" | "left" | "center";
  className?: string;
}

export default function ImageMaskReveal({
  children,
  direction = "up",
  className = "",
}: ImageMaskRevealProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion) return;
    ensureGsapPlugins();

    const frame = frameRef.current;
    const inner = innerRef.current;
    if (!frame || !inner) return;

    const initialClip =
      direction === "left"
        ? "inset(0% 100% 0% 0%)"
        : direction === "center"
          ? "inset(14% 14% 14% 14%)"
          : "inset(100% 0% 0% 0%)";

    const ctx = gsap.context(() => {
      gsap.set(frame, { clipPath: initialClip });
      gsap.set(inner, { scale: 1.08 });

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: frame,
          start: "top 84%",
          end: "top 40%",
          scrub: 0.6,
        },
      });

      tl.to(frame, { clipPath: "inset(0% 0% 0% 0%)", ease: "power2.out" }, 0).to(
        inner,
        { scale: 1, ease: "power2.out" },
        0
      );
    }, frame);

    return () => ctx.revert();
  }, [reducedMotion, direction]);

  return (
    <div ref={frameRef} className={`overflow-hidden ${className}`}>
      <div ref={innerRef} className="h-full w-full will-change-transform">
        {children}
      </div>
    </div>
  );
}
