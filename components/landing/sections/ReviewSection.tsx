"use client";

import { useRef, type ReactNode } from "react";
import { useScrollReveal } from "../animations/useScrollReveal";

/** Full-width review section: centered heading block, then content across the whole container. */
export default function ReviewSection({
  id,
  eyebrow,
  title,
  note,
  actions,
  children,
}: {
  id: string;
  eyebrow: ReactNode;
  title: string;
  note?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useScrollReveal(ref);

  return (
    <section ref={ref} id={id} aria-labelledby={`${id}-heading`} className="mt-16 scroll-mt-24 border-t border-[#151515]/12 pt-12 lg:mt-24 lg:pt-16">
      <header data-reveal className="mx-auto max-w-[640px] text-center">
        <p className="sig-eyebrow text-[#686866]">{eyebrow}</p>
        <h2 id={`${id}-heading`} className="mt-3 text-[clamp(1.7rem,3vw,2.5rem)] font-semibold leading-[1.1] tracking-[-0.028em] text-[#151515]">
          {title}
        </h2>
        {note ? <p className="mx-auto mt-3 max-w-[44ch] text-[15px] leading-[1.55] text-[#686866]">{note}</p> : null}
        {actions ? <div className="mt-4 flex justify-center">{actions}</div> : null}
      </header>
      <div className="mt-12 lg:mt-16">{children}</div>
    </section>
  );
}
