"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ensureGsapPlugins, gsap, ScrollTrigger } from "@/app/landing-page/animations/gsap";
import { ArrowUpRightIcon } from "@/app/landing-page/components/LandingIcons";
import CircularNavigation from "../animations/CircularNavigation";
import ImageMaskReveal from "../animations/ImageMaskReveal";
import MagneticButton from "../animations/MagneticButton";
import { ECOSYSTEM_HEADER, ECOSYSTEM_PRODUCTS } from "../config/product-config";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { useSmoothScroll } from "../layout/SmoothScrollProvider";

export default function ProductEcosystem() {
  const sectionRef = useRef<HTMLElement>(null);
  const desktopStageRef = useRef<HTMLDivElement>(null);
  const stRef = useRef<ScrollTrigger | null>(null);
  const imgFrameRefs = useRef<(HTMLDivElement | null)[]>([]);
  const titleRefs = useRef<(HTMLHeadingElement | null)[]>([]);
  const metaRefs = useRef<(HTMLDivElement | null)[]>([]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [scrollProgress, setScrollProgress] = useState(0);
  const activeIdxRef = useRef(0);
  const prevIdxRef = useRef(0);
  const reducedMotion = useReducedMotion();
  const { scrollTo } = useSmoothScroll();

  useEffect(() => {
    if (reducedMotion) return;
    ensureGsapPlugins();

    const stage = desktopStageRef.current;
    if (!stage) return;

    const mm = gsap.matchMedia();

    mm.add("(min-width: 1024px)", () => {
      imgFrameRefs.current.forEach((el, idx) => {
        if (el) gsap.set(el, { opacity: idx === 0 ? 1 : 0 });
      });

      const count = ECOSYSTEM_PRODUCTS.length;
      const st = ScrollTrigger.create({
        trigger: stage,
        start: "top top",
        end: () => `+=${(count - 1) * 92}%`,
        pin: true,
        scrub: true,
        anticipatePin: 1,
        onUpdate: (self) => {
          const p = self.progress;
          setScrollProgress(p);
          const nextIdx = Math.min(
            count - 1,
            Math.max(0, Math.round(p * (count - 1)))
          );
          if (nextIdx !== activeIdxRef.current) {
            prevIdxRef.current = activeIdxRef.current;
            activeIdxRef.current = nextIdx;
            setActiveIndex(nextIdx);
          }
        },
      });
      stRef.current = st;

      return () => {
        st.kill();
        stRef.current = null;
      };
    });

    return () => mm.revert();
  }, [reducedMotion]);

  // Synchronized directional title clip-mask, staggered body, and right-side image reveal
  useEffect(() => {
    if (reducedMotion) return;
    ensureGsapPlugins();

    const prevIdx = prevIdxRef.current;
    const isForward = activeIndex >= prevIdx;

    const activeTitle = titleRefs.current[activeIndex];
    const activeMeta = metaRefs.current[activeIndex];
    const activeImg = imgFrameRefs.current[activeIndex];
    const outgoingImg = prevIdx !== activeIndex ? imgFrameRefs.current[prevIdx] : null;

    if (activeTitle) {
      gsap.fromTo(
        activeTitle,
        { clipPath: "inset(0% 0% 100% 0%)", y: isForward ? 28 : -28 },
        {
          clipPath: "inset(0% 0% 0% 0%)",
          y: 0,
          duration: 0.56,
          ease: "power3.out",
        }
      );
    }

    if (activeMeta) {
      gsap.fromTo(
        activeMeta.children,
        { opacity: 0, y: 14 },
        {
          opacity: 1,
          y: 0,
          duration: 0.45,
          stagger: 0.06,
          delay: 0.08,
          ease: "power2.out",
        }
      );
    }

    if (outgoingImg) {
      gsap.to(outgoingImg, {
        xPercent: isForward ? 8 : -6,
        opacity: 0,
        duration: 0.48,
        ease: "power2.in",
      });
    }

    if (activeImg) {
      gsap.fromTo(
        activeImg,
        {
          clipPath: isForward
            ? "inset(0% 0% 0% 100% round 4px)"
            : "inset(0% 100% 0% 0% round 4px)",
          xPercent: isForward ? 8 : -8,
          scale: 1.05,
          opacity: 1,
        },
        {
          clipPath: "inset(0% 0% 0% 0% round 4px)",
          xPercent: 0,
          scale: 1,
          opacity: 1,
          duration: 0.72,
          ease: "power3.out",
        }
      );
    }
  }, [activeIndex, reducedMotion]);

  const handleSelectProduct = useCallback(
    (idx: number) => {
      const st = stRef.current;
      if (st) {
        const count = ECOSYSTEM_PRODUCTS.length;
        const targetScroll = st.start + (idx / Math.max(1, count - 1)) * (st.end - st.start);
        scrollTo(targetScroll);
      } else {
        setActiveIndex(idx);
        setScrollProgress(idx / Math.max(1, ECOSYSTEM_PRODUCTS.length - 1));
      }
    },
    [scrollTo]
  );

  return (
    <section
      id="ecosystem"
      ref={sectionRef}
      aria-label="Product ecosystem"
      className="relative pt-24 pb-16 text-[#151515] md:pt-32"
    >
      {/* Introductory heading precedes the pinned showcase so it does not compete inside it */}
      <div className="sig-container pb-14 lg:pb-24">
        <div className="mx-auto max-w-[780px] text-center">
          <p className="sig-eyebrow text-[#686866]">{ECOSYSTEM_HEADER.eyebrow}</p>
          <h2 className="sig-section-title mt-4 text-[#151515]">
            {ECOSYSTEM_HEADER.title}
          </h2>
          <p className="sig-lead mt-4 text-[#686866]">{ECOSYSTEM_HEADER.subtitle}</p>
        </div>
      </div>

      {/* Desktop expansive 3-zone pinned showcase matching Orionix spatial geometry */}
      <div
        ref={desktopStageRef}
        className="relative hidden h-[100svh] w-full overflow-hidden lg:block"
      >
        {/* Zone 1 (Left 0–25%): Off-screen giant arc and curved product numbers */}
        <div className="absolute inset-y-0 left-0 z-10 w-[26vw]">
          <CircularNavigation
            items={ECOSYSTEM_PRODUCTS}
            activeIndex={activeIndex}
            scrollProgress={scrollProgress}
            onSelect={handleSelectProduct}
          />
        </div>

        {/* Zone 2 (Middle 34–64%): Vertically centered left-aligned typography */}
        <div className="absolute left-[34vw] top-1/2 z-10 w-[30vw] max-w-[440px] -translate-y-1/2">
          <div className="min-h-[270px]">
            {ECOSYSTEM_PRODUCTS.map((product, idx) => {
              const isActive = activeIndex === idx;
              if (!isActive && !reducedMotion) return null;

              return (
                <div key={product.id} className={reducedMotion ? "mb-8" : ""}>
                  <div className="flex items-center gap-2.5">
                    <span className="sig-tabular text-[12px] font-semibold tracking-[0.08em] text-[#C83228]">
                      {product.index}
                    </span>
                    <span className="text-[11.5px] font-medium uppercase tracking-[0.14em] text-[#686866]">
                      {product.tag}
                    </span>
                    {product.isUpcoming && (
                      <span className="rounded-full border border-[#151515]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#151515]">
                        Upcoming
                      </span>
                    )}
                  </div>

                  <h3
                    ref={(el) => {
                      titleRefs.current[idx] = el;
                    }}
                    className="mt-4 text-[clamp(2.1rem,3.1vw,2.9rem)] font-semibold leading-[1.06] tracking-[-0.025em] text-[#151515]"
                    style={{ willChange: "clip-path, transform" }}
                  >
                    {product.name}
                  </h3>

                  <div
                    ref={(el) => {
                      metaRefs.current[idx] = el;
                    }}
                  >
                    <p className="mt-5 max-w-[36ch] text-[16px] leading-[1.6] text-[#686866]">
                      {product.description}
                    </p>

                    <div className="mt-8">
                      <MagneticButton href={product.ctaHref} variant="pill-dark">
                        <span>{product.ctaLabel}</span>
                        <ArrowUpRightIcon
                          size={15}
                          className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                        />
                      </MagneticButton>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Zone 3 (Right 69–103%): Large right-bleeding unbordered product photography / UI */}
        <div className="absolute left-[69vw] right-[-3vw] top-1/2 z-[5] h-[64vh] max-h-[620px] -translate-y-1/2">
          <div className="relative h-full w-full overflow-hidden">
            {ECOSYSTEM_PRODUCTS.map((product, idx) => {
              const isActive = activeIndex === idx;
              return (
                <div
                  key={product.id}
                  ref={(el) => {
                    imgFrameRefs.current[idx] = el;
                  }}
                  className="absolute inset-0 h-full w-full overflow-hidden rounded-l-[4px] bg-[#E8E6E1]"
                  style={{
                    zIndex: isActive ? 3 : 1,
                    opacity: reducedMotion ? (isActive ? 1 : 0) : undefined,
                    pointerEvents: isActive ? "auto" : "none",
                    willChange: "clip-path, transform, opacity",
                  }}
                >
                  <Image
                    src={product.asset.src}
                    alt={product.asset.alt}
                    fill
                    sizes="36vw"
                    className="object-cover object-left-top"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Responsive Mobile & Tablet (< 1024px) narrative with subtle curved-line accent */}
      <div className="sig-container relative space-y-16 lg:hidden">
        {ECOSYSTEM_PRODUCTS.map((product) => (
          <article key={product.id} className="relative space-y-5 border-l border-[#151515]/12 pl-5">
            <ImageMaskReveal
              direction="up"
              className="aspect-[16/10] w-full rounded-[6px] bg-[#E8E6E1]"
            >
              <div className="relative h-full w-full">
                <Image
                  src={product.asset.src}
                  alt={product.asset.alt}
                  fill
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover object-top"
                />
              </div>
            </ImageMaskReveal>

            <div>
              <div className="flex items-center gap-2.5">
                <span className="sig-tabular text-[12px] font-semibold tracking-[0.08em] text-[#C83228]">
                  {product.index}
                </span>
                <span className="text-[12px] font-medium uppercase tracking-[0.12em] text-[#686866]">
                  {product.tag}
                </span>
                {product.isUpcoming && (
                  <span className="rounded-full border border-[#151515]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#151515]">
                    Upcoming
                  </span>
                )}
              </div>

              <h3 className="mt-2.5 text-[28px] font-semibold leading-[1.12] tracking-[-0.02em] text-[#151515]">
                {product.name}
              </h3>

              <p className="mt-3 max-w-[46ch] text-[15px] leading-[1.6] text-[#686866]">
                {product.description}
              </p>

              <div className="mt-5">
                <MagneticButton
                  href={product.ctaHref}
                  variant="inline-link"
                  className="text-[#151515]"
                >
                  <span>{product.ctaLabel}</span>
                  <ArrowUpRightIcon size={14} />
                </MagneticButton>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
