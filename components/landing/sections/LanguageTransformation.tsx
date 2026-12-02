"use client";

import { useEffect, useRef } from "react";
import { ensureGsapPlugins, gsap, ScrollTrigger } from "@/app/landing-page/animations/gsap";
import DecryptedText, { type DecryptedTextHandle } from "../animations/DecryptedText";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { useContinuousCanvas } from "../layout/ContinuousCanvas";

export default function LanguageTransformation() {
  const sectionRef = useRef<HTMLElement>(null);
  const decryptedRef = useRef<DecryptedTextHandle>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const captionRef = useRef<HTMLParagraphElement>(null);
  const reducedMotion = useReducedMotion();
  const { setThemeProgress } = useContinuousCanvas();

  useEffect(() => {
    if (reducedMotion) {
      return;
    }
    ensureGsapPlugins();

    const section = sectionRef.current;
    const dot = dotRef.current;
    const caption = captionRef.current;
    if (!section) return;

    const st = ScrollTrigger.create({
      trigger: section,
      start: "top top",
      end: () => (window.innerWidth >= 768 ? "+=220%" : "+=145%"),
      pin: true,
      scrub: true,
      anticipatePin: 1,
      onUpdate: (self) => {
        const p = self.progress;

        // 0-25%: Light bg & English
        // 25-50%: Background smoothly interpolates #F6F5F3 -> #181818
        if (p <= 0.25) {
          setThemeProgress(0);
        } else if (p <= 0.5) {
          setThemeProgress((p - 0.25) / 0.25);
        } else {
          setThemeProgress(1);
        }

        // 50-85%: English transforms smoothly into German
        if (p <= 0.5) {
          decryptedRef.current?.setProgress(0);
        } else if (p <= 0.85) {
          decryptedRef.current?.setProgress((p - 0.5) / 0.35);
        } else {
          decryptedRef.current?.setProgress(1);
        }

        // 85-100%: Tracking point emerges beneath German statement to connect to Visa Tracker
        if (dot) {
          const dotProgress = p <= 0.82 ? 0 : Math.min(1, (p - 0.82) / 0.14);
          gsap.set(dot, {
            opacity: dotProgress,
            scale: 0.4 + dotProgress * 0.6,
          });
        }

        if (caption) {
          const capProgress = p <= 0.55 ? 0 : Math.min(1, (p - 0.55) / 0.2);
          gsap.set(caption, { opacity: capProgress * 0.72 });
        }
      },
      onLeave: () => {
        setThemeProgress(1);
        decryptedRef.current?.setProgress(1);
      },
      onLeaveBack: () => {
        setThemeProgress(0);
        decryptedRef.current?.setProgress(0);
      },
    });

    return () => {
      st.kill();
    };
  }, [reducedMotion, setThemeProgress]);

  if (reducedMotion) {
    return (
      <section
        id="transformation"
        aria-label="Language transition statement"
        className="flex min-h-[70svh] flex-col items-center justify-center bg-[#181818] px-6 py-24 text-center text-[#F6F5F3]"
      >
        <p className="sig-eyebrow text-[#A5A5A5]">EVERY JOURNEY BEGINS WITH A SINGLE STEP.</p>
        <h2 className="sig-transformation-title mt-5 max-w-[18ch] text-[#F6F5F3]">
          Jede Reise beginnt mit einem einzigen Schritt.
        </h2>
      </section>
    );
  }

  return (
    <section
      id="transformation"
      ref={sectionRef}
      aria-label="English to German transformation"
      className="relative flex min-h-[100svh] w-full flex-col items-center justify-center px-5 py-20 text-center"
      style={{ color: "var(--canvas-fg, #151515)" }}
    >
      <div className="mx-auto flex w-full max-w-[1040px] flex-col items-center">
        <p
          ref={captionRef}
          className="sig-eyebrow mb-6"
          style={{ opacity: 0, color: "var(--canvas-muted, #686866)" }}
        >
          ENGLISH TO GERMAN
        </p>

        {/* Reserved height prevents vertical layout shift across word length transformation */}
        <h2 className="sig-transformation-title flex min-h-[3.3em] w-full items-center justify-center">
          <DecryptedText ref={decryptedRef} className="block max-w-[20ch]" />
        </h2>

        {/* Luminous origin tracking point leading seamlessly into Visa Tracker */}
        <div
          ref={dotRef}
          aria-hidden="true"
          className="mt-12 flex flex-col items-center"
          style={{ opacity: 0 }}
        >
          <span className="block h-3 w-3 rounded-full bg-[#C83228] ring-4 ring-[#C83228]/25" />
          <span className="mt-3 block h-10 w-[1px] bg-gradient-to-b from-[#F6F5F3]/55 to-transparent" />
        </div>
      </div>
    </section>
  );
}
