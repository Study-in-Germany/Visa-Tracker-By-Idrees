"use client";

import ScrollReveal from "../animations/ScrollReveal";
import { MANIFESTO_COPY } from "../config/landing-content";

export default function IntroductionReveal() {
  return (
    <section
      id="manifesto"
      aria-label="Study in Germany manifesto"
      className="relative py-24 md:py-36 lg:py-44"
    >
      <div className="sig-container">
        <div className="mx-auto max-w-[980px]">
          <ScrollReveal
            lines={MANIFESTO_COPY.lines}
            blurStrength={6}
            startingOpacity={0.16}
            className="sig-manifesto-text text-[#151515]"
          />
        </div>
      </div>
    </section>
  );
}
