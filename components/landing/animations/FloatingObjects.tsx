"use client";

import { useEffect, useRef } from "react";
import { ensureGsapPlugins, gsap } from "@/app/landing-page/animations/gsap";
import { HERO_FLOATING_OBJECTS } from "../config/landing-content";
import { useReducedMotion } from "../hooks/useReducedMotion";

interface FloatingObjectsProps {
  onRegisterObjects?: (nodes: HTMLElement[]) => void;
}

export default function FloatingObjects({ onRegisterObjects }: FloatingObjectsProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const objectRefs = useRef<(HTMLDivElement | null)[]>([]);
  const parallaxRefs = useRef<(HTMLDivElement | null)[]>([]);
  const floatRefs = useRef<(HTMLDivElement | null)[]>([]);
  const exitRefs = useRef<(HTMLDivElement | null)[]>([]);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const validNodes = objectRefs.current.filter((n): n is HTMLDivElement => Boolean(n));
    onRegisterObjects?.(validNodes);

    if (reducedMotion) return;
    ensureGsapPlugins();

    const ctx = gsap.context(() => {
      const exitTl = gsap.timeline({
        scrollTrigger: {
          trigger: wrapperRef.current?.parentElement,
          start: "top top",
          end: "bottom top",
          scrub: 0.75,
          invalidateOnRefresh: true,
        },
      });

      HERO_FLOATING_OBJECTS.forEach((spec, idx) => {
        const pos = spec.desktopPos;
        const outer = objectRefs.current[idx];
        const innerFloat = floatRefs.current[idx];
        if (!outer || !innerFloat) return;

        const exitEl = exitRefs.current[idx];
        if (exitEl) {
          exitTl.to(
            exitEl,
            { x: pos.exitX, y: pos.exitY, rotation: pos.exitRotate, opacity: 0, ease: "power1.in", duration: Math.max(0.5, 1 - pos.exitDelay) },
            pos.exitDelay
          );
        }

        // 1. Calm entrance from left perimeter
        gsap.fromTo(
          outer,
          {
            opacity: 0,
            x: pos.enterFromX,
            y: pos.enterFromY,
            scale: 0.92,
          },
          {
            opacity: pos.baseOpacity ?? 1,
            x: 0,
            y: 0,
            scale: 1,
            duration: 1.15,
            delay: 0.12 + idx * 0.11,
            ease: "power3.out",
          }
        );

        // 2. Unsynchronized low-gravity 3D floating simulation (separate X, Y, rotate cycles)
        gsap.to(innerFloat, {
          y: pos.floatY,
          duration: pos.floatDuration,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
          delay: pos.phaseDelay,
        });

        gsap.to(innerFloat, {
          x: pos.floatX,
          duration: pos.floatDuration * 1.24,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
          delay: pos.phaseDelay + 0.7,
        });

        gsap.to(innerFloat, {
          rotation: pos.rotate + pos.floatRotate,
          rotateX: pos.rotateX + 3,
          rotateY: pos.rotateY + 4,
          duration: pos.floatDuration * 1.42,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
          delay: pos.phaseDelay + 0.3,
        });
      });
    }, wrapperRef);

    // 3. Smooth interpolated pointer displacement (never snaps directly to cursor)
    const quickSetters = HERO_FLOATING_OBJECTS.map((spec, idx) => {
      const target = parallaxRefs.current[idx];
      if (!target) return null;
      return {
        depth: spec.desktopPos.depth,
        x: gsap.quickTo(target, "x", { duration: 1.25, ease: "power3.out" }),
        y: gsap.quickTo(target, "y", { duration: 1.25, ease: "power3.out" }),
        rx: gsap.quickTo(target, "rotateX", { duration: 1.35, ease: "power3.out" }),
        ry: gsap.quickTo(target, "rotateY", { duration: 1.35, ease: "power3.out" }),
      };
    });

    const onPointerMove = (event: PointerEvent) => {
      const nx = (event.clientX / window.innerWidth - 0.5) * 2;
      const ny = (event.clientY / window.innerHeight - 0.5) * 2;
      quickSetters.forEach((setter) => {
        if (!setter) return;
        setter.x(-nx * setter.depth);
        setter.y(-ny * setter.depth * 0.7);
        setter.rx(-ny * 4.5);
        setter.ry(nx * 5.5);
      });
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      ctx.revert();
    };
  }, [reducedMotion, onRegisterObjects]);

  return (
    <div
      ref={wrapperRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[4] overflow-hidden"
    >
      {HERO_FLOATING_OBJECTS.map((spec, idx) => {
        const pos = spec.desktopPos;
        const zLayerClass =
          pos.depthLayer === "front"
            ? "z-[6]"
            : pos.depthLayer === "mid"
              ? "z-[5]"
              : "z-[3]";

        return (
          <div
            key={spec.id}
            ref={(el) => {
              objectRefs.current[idx] = el;
            }}
            data-hero-object={spec.id}
            className={`absolute hidden md:block ${zLayerClass}`}
            style={{
              top: pos.top,
              bottom: pos.bottom,
              left: pos.left,
              width: `clamp(${Math.round(pos.size * 0.48)}px, 7.6vw, ${pos.size}px)`,
              height: `clamp(${Math.round(pos.size * 0.48)}px, 7.6vw, ${pos.size}px)`,
              perspective: "900px",
              opacity: reducedMotion ? (pos.baseOpacity ?? 1) : undefined,
              willChange: "transform, opacity",
            }}
          >
            <div
              ref={(el) => {
                exitRefs.current[idx] = el;
              }}
              className="h-full w-full"
            >
            <div
              ref={(el) => {
                parallaxRefs.current[idx] = el;
              }}
              className="h-full w-full"
              style={{ transformStyle: "preserve-3d", willChange: "transform" }}
            >
              <div
                ref={(el) => {
                  floatRefs.current[idx] = el;
                }}
                className="relative h-full w-full"
                style={{
                  transform: `rotate(${pos.rotate}deg) rotateX(${pos.rotateX}deg) rotateY(${pos.rotateY}deg)`,
                  filter: "drop-shadow(0 8px 14px rgba(21, 21, 21, 0.08))",
                  willChange: "transform",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={spec.src}
                  alt=""
                  width={pos.size}
                  height={pos.size}
                  className="h-full w-full select-none object-contain"
                  loading="eager"
                  decoding="async"
                />
              </div>
            </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
