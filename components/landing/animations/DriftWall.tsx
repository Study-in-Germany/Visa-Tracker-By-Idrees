"use client";

import { useEffect, useMemo, useRef } from "react";
import Image, { type StaticImageData } from "next/image";
import { ensureGsapPlugins, gsap } from "@/app/landing-page/animations/gsap";
import { useReducedMotion } from "../hooks/useReducedMotion";

export interface DriftWallItem {
  image: StaticImageData | string;
  title?: string;
  href?: string;
}

interface DriftWallProps {
  items: DriftWallItem[];
  columns?: number;
  tileWidth?: number;
  tileHeight?: number;
  gap?: number;
  radius?: number;
  tilt?: number;
  turn?: number;
  roll?: number;
  perspective?: number;
  speed?: number;
  direction?: "up" | "down";
  variance?: number;
  parallax?: number;
  compact?: boolean;
  className?: string;
}

export default function DriftWall({
  items,
  columns = 4,
  tileWidth = 210,
  tileHeight = 142,
  gap = 16,
  radius = 8,
  tilt = 14,
  turn = -16,
  roll = -3,
  perspective = 1200,
  speed = 26,
  direction = "up",
  variance = 0.35,
  parallax = 0.45,
  compact = false,
  className = "",
}: DriftWallProps) {
  const mask = compact
    ? "linear-gradient(90deg, transparent 0%, #000 9%, #000 91%, transparent 100%), linear-gradient(180deg, transparent 0%, #000 14%, #000 86%, transparent 100%)"
    : `linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.06) 10%, rgba(0,0,0,0.22) 24%, rgba(0,0,0,0.55) 40%, rgba(0,0,0,0.88) 56%, #000 70%), linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.5) 9%, #000 20%, #000 66%, rgba(0,0,0,0.5) 79%, transparent 90%)`;
  const containerRef = useRef<HTMLDivElement>(null);
  const planeRef = useRef<HTMLDivElement>(null);
  const colTrackRefs = useRef<(HTMLDivElement | null)[]>([]);
  const reducedMotion = useReducedMotion();

  const distributedColumns = useMemo(() => {
    const safeCols = Math.max(2, columns);
    const cols: DriftWallItem[][] = Array.from({ length: safeCols }, () => []);
    const minPerCol = 5;

    for (let c = 0; c < safeCols; c++) {
      for (let r = 0; r < minPerCol; r++) {
        const idx = (c * 3 + r) % items.length;
        cols[c].push(items[idx]);
      }
    }
    return cols;
  }, [items, columns]);

  // Subtle continuous drift per column + smooth pointer parallax
  useEffect(() => {
    if (reducedMotion) return;
    ensureGsapPlugins();

    const container = containerRef.current;
    const plane = planeRef.current;
    if (!container || !plane) return;

    const tweens: gsap.core.Tween[] = [];

    colTrackRefs.current.forEach((track, idx) => {
      if (!track) return;
      const singleHeight = track.scrollHeight / 2;
      if (!singleHeight) return;

      const isOdd = idx % 2 === 1;
      const colDir = direction === "up" ? (isOdd ? 1 : -1) : isOdd ? -1 : 1;
      const factor = 1 + ((idx % 3) - 1) * variance * 0.45;
      const duration = Math.max(14, singleHeight / (speed * factor));

      gsap.set(track, { y: colDir > 0 ? -singleHeight : 0 });

      const tween = gsap.to(track, {
        y: colDir > 0 ? 0 : -singleHeight,
        duration,
        ease: "none",
        repeat: -1,
      });
      tweens.push(tween);
    });

    const quickRotX = gsap.quickTo(plane, "rotateX", { duration: 0.9, ease: "power3.out" });
    const quickRotY = gsap.quickTo(plane, "rotateY", { duration: 0.9, ease: "power3.out" });
    const quickX = gsap.quickTo(plane, "x", { duration: 0.9, ease: "power3.out" });

    const onPointerMove = (event: PointerEvent) => {
      if (parallax <= 0) return;
      const nx = (event.clientX / window.innerWidth - 0.5) * 2;
      const ny = (event.clientY / window.innerHeight - 0.5) * 2;
      quickRotX(tilt - ny * 4.5 * parallax);
      quickRotY(turn + nx * 6.0 * parallax);
      quickX(-nx * 14 * parallax);
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      tweens.forEach((t) => t.kill());
    };
  }, [reducedMotion, tilt, turn, speed, direction, variance, parallax]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`relative select-none overflow-hidden ${className}`}
      style={{ perspective: `${perspective}px`, WebkitMaskImage: mask, maskImage: mask, WebkitMaskComposite: "source-in", maskComposite: "intersect" }}
    >
      <div
        ref={planeRef}
        className="flex items-start justify-center"
        style={{
          gap: `${gap}px`,
          transformStyle: "preserve-3d",
          transform: `rotateX(${tilt}deg) rotateY(${turn}deg) rotateZ(${roll}deg) translate3d(0, -6%, -40px)`,
          willChange: "transform",
        }}
      >
        {distributedColumns.map((colItems, colIdx) => {
          const doubled = [...colItems, ...colItems];
          return (
            <div
              key={colIdx}
              className="shrink-0"
              style={{
                width: `${tileWidth}px`,
                transform: `translateZ(${(colIdx % 2 === 0 ? 1 : -1) * 14}px)`,
              }}
            >
              <div
                ref={(el) => {
                  colTrackRefs.current[colIdx] = el;
                }}
                className="flex flex-col"
                style={{ gap: `${gap}px`, willChange: "transform" }}
              >
                {doubled.map((item, itemIdx) => (
                  <div
                    key={`${colIdx}-${itemIdx}`}
                    className="sig-drift-tile relative overflow-hidden bg-[#EAE8E3]"
                    style={{
                      width: `${tileWidth}px`,
                      height: `${tileHeight}px`,
                      borderRadius: `${radius}px`,
                      boxShadow: "0 12px 30px rgba(21, 21, 21, 0.08)",
                    }}
                  >
                    <Image
                      src={item.image}
                      alt={item.title || ""}
                      fill
                      sizes={`${tileWidth}px`}
                      className={`object-cover object-center ${compact ? "opacity-100" : "opacity-[0.86] saturate-[0.88] contrast-[0.98]"}`}
                      priority={colIdx < 2 && itemIdx < 3}
                    />
                    {!compact && (
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          "linear-gradient(180deg, rgba(246,245,243,0.08) 0%, rgba(246,245,243,0.18) 100%)",
                      }}
                    />
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
