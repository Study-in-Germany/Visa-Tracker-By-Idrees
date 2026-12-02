"use client";

import { useEffect, useState } from "react";
import type { EcosystemProduct } from "../config/product-config";

interface CircularNavigationProps {
  items: EcosystemProduct[];
  activeIndex: number;
  scrollProgress: number; // 0..1 continuous across all products
  onSelect: (index: number) => void;
}

export default function CircularNavigation({
  items,
  activeIndex,
  scrollProgress,
  onSelect,
}: CircularNavigationProps) {
  const [dims, setDims] = useState({ vw: 1440, vh: 900 });

  useEffect(() => {
    const update = () => {
      setDims({ vw: window.innerWidth, vh: window.innerHeight });
    };
    update();
    window.addEventListener("resize", update, { passive: true });
    return () => window.removeEventListener("resize", update);
  }, []);

  const count = items.length;
  const activeFloatIndex = scrollProgress * Math.max(1, count - 1);

  // Giant off-screen circle: diameter ~156vh, center far outside left edge,
  // rightmost apex around 19vw from left edge of viewport.
  const radius = Math.round(dims.vh * 0.78);
  const apexX = Math.max(180, Math.min(290, Math.round(dims.vw * 0.195)));
  const centerX = apexX - radius; // deeply negative -> outside left viewport boundary
  const centerY = Math.round(dims.vh * 0.5);
  const angleStepDeg = 14.5;

  return (
    <div
      className="pointer-events-none relative h-[100svh] w-full select-none"
      aria-label="Ecosystem navigation"
    >
      {/* Single subtle curved line of the giant off-screen circle */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      >
        <circle
          cx={centerX}
          cy={centerY}
          r={radius}
          fill="none"
          stroke="rgba(21, 21, 21, 0.13)"
          strokeWidth="1"
        />
        {/* Active apex arc segment & indicator dot */}
        <circle
          cx={centerX}
          cy={centerY}
          r={radius}
          fill="none"
          stroke="#C83228"
          strokeWidth="1.5"
          strokeDasharray={`52 ${Math.round(2 * Math.PI * radius)}`}
          strokeDashoffset="26"
          style={{
            transformOrigin: `${centerX}px ${centerY}px`,
            transform: `rotate(${-activeFloatIndex * 4}deg)`,
            transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        />
        <circle cx={apexX} cy={centerY} r="4" fill="#C83228" />
      </svg>

      {/* Product numbers positioned along the visible shallow arc */}
      {items.map((item, idx) => {
        const delta = idx - activeFloatIndex;
        const angleDeg = delta * angleStepDeg;
        const angleRad = (angleDeg * Math.PI) / 180;
        const x = centerX + Math.cos(angleRad) * radius;
        const y = centerY + Math.sin(angleRad) * radius;
        const isActive = activeIndex === idx;
        const distance = Math.abs(delta);
        const opacity = Math.max(0.18, 1 - distance * 0.34);

        // Hide numbers that have rotated far above/below the viewport edge
        if (y < -40 || y > dims.vh + 40) return null;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(idx)}
            aria-current={isActive ? "step" : undefined}
            aria-label={`${item.index} ${item.name}`}
            className="pointer-events-auto absolute flex -translate-y-1/2 items-center rounded-[4px] py-1.5 pl-5 pr-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#151515]"
            style={{
              left: `${x}px`,
              top: `${y}px`,
              opacity,
              transform: `translate3d(0, -50%, 0) rotate(${isActive ? 0 : delta * 9}deg)`,
              transformOrigin: "left center",
              transition: "opacity 220ms ease",
            }}
          >
            <span
              className="sig-tabular transition-all duration-200"
              style={{
                fontSize: isActive ? "42px" : "19px",
                lineHeight: 1,
                fontWeight: isActive ? 700 : 500,
                letterSpacing: "-0.03em",
                color: isActive ? "#151515" : "#686866",
              }}
            >
              {item.index}
            </span>
          </button>
        );
      })}
    </div>
  );
}
