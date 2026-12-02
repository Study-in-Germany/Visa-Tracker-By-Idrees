"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useSmoothScroll } from "../layout/SmoothScrollProvider";

interface MagneticButtonProps {
  children: ReactNode;
  href?: string;
  external?: boolean;
  onClick?: () => void;
  className?: string;
  /** Extra Lenis offset (px) for in-page anchors, e.g. negative to clear the fixed navbar. */
  scrollOffset?: number;
  variant?: "pill-dark" | "pill-light" | "pill-accent" | "outline" | "inline-link";
}

export default function MagneticButton({
  children,
  href,
  external,
  onClick,
  className = "",
  scrollOffset = 0,
  variant = "pill-dark",
}: MagneticButtonProps) {
  const { scrollTo } = useSmoothScroll();

  const variantClasses: Record<NonNullable<MagneticButtonProps["variant"]>, string> = {
    "pill-dark":
      "relative inline-flex h-11 items-center justify-center gap-3 rounded-[6px] px-4 text-[14px] font-medium transition-colors before:absolute before:inset-x-0 before:-inset-y-[2px] before:content-[''] md:h-12 md:px-6 md:text-[15px] [&:has(>svg:last-child)]:pr-0 [&>svg:last-child]:box-content [&>svg:last-child]:border-l [&>svg:last-child]:border-current/25 [&>svg:last-child]:px-3 [&>svg:last-child]:py-[14px] md:[&>svg:last-child]:px-3.5 md:[&>svg:last-child]:py-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 bg-[#151515] text-[#F6F5F3] hover:bg-[#2A2A28] active:bg-black focus-visible:outline-[#151515]",
    "pill-light":
      "relative inline-flex h-11 items-center justify-center gap-3 rounded-[6px] px-4 text-[14px] font-medium transition-colors before:absolute before:inset-x-0 before:-inset-y-[2px] before:content-[''] md:h-12 md:px-6 md:text-[15px] [&:has(>svg:last-child)]:pr-0 [&>svg:last-child]:box-content [&>svg:last-child]:border-l [&>svg:last-child]:border-current/25 [&>svg:last-child]:px-3 [&>svg:last-child]:py-[14px] md:[&>svg:last-child]:px-3.5 md:[&>svg:last-child]:py-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 bg-[#F6F5F3] text-[#151515] hover:bg-[#E8E6E1] active:bg-[#DAD8D3] focus-visible:outline-[#F6F5F3]",
    "pill-accent":
      "relative inline-flex h-11 items-center justify-center gap-3 rounded-[6px] px-4 text-[14px] font-medium transition-colors before:absolute before:inset-x-0 before:-inset-y-[2px] before:content-[''] md:h-12 md:px-6 md:text-[15px] [&:has(>svg:last-child)]:pr-0 [&>svg:last-child]:box-content [&>svg:last-child]:border-l [&>svg:last-child]:border-current/25 [&>svg:last-child]:px-3 [&>svg:last-child]:py-[14px] md:[&>svg:last-child]:px-3.5 md:[&>svg:last-child]:py-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 bg-[#C83228] text-[#F6F5F3] hover:bg-[#A92820] focus-visible:outline-[#C83228]",
    outline:
      "relative inline-flex h-11 items-center justify-center gap-3 rounded-[6px] px-4 text-[14px] font-medium transition-colors before:absolute before:inset-x-0 before:-inset-y-[2px] before:content-[''] md:h-12 md:px-6 md:text-[15px] [&:has(>svg:last-child)]:pr-0 [&>svg:last-child]:box-content [&>svg:last-child]:border-l [&>svg:last-child]:border-current/25 [&>svg:last-child]:px-3 [&>svg:last-child]:py-[14px] md:[&>svg:last-child]:px-3.5 md:[&>svg:last-child]:py-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 border border-[#151515]/30 text-[#151515] hover:border-[#151515] hover:bg-[#151515]/5 active:bg-[#151515]/10 focus-visible:outline-[#151515]",
    "inline-link":
      "inline-flex min-h-[44px] items-center gap-2 text-[15px] font-medium underline decoration-current/30 underline-offset-[6px] transition-colors hover:decoration-current focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current",
  };

  const combinedClass = `group ${variantClasses[variant]} ${className}`;

  const renderControl = () => {
    if (href && href.startsWith("#")) {
      return (
        <a
          href={href}
          onClick={(e) => {
            e.preventDefault();
            scrollTo(href, { offset: scrollOffset });
            onClick?.();
          }}
          className={combinedClass}
        >
          {children}
        </a>
      );
    }

    if (href && external) {
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={combinedClass}
        >
          {children}
        </a>
      );
    }

    if (href) {
      return (
        <Link href={href} className={combinedClass}>
          {children}
        </Link>
      );
    }

    return (
      <button type="button" onClick={onClick} className={combinedClass}>
        {children}
      </button>
    );
  };

  return renderControl();
}
