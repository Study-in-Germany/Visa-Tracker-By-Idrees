"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import WhatsAppBrandIcon from "@/components/whatsapp/WhatsAppBrandIcon";
import { useRouter } from "next/navigation";
import { ensureGsapPlugins, gsap } from "@/app/landing-page/animations/gsap";
import { WHATSAPP_CHANNELS, whatsappSupport } from "@/lib/whatsapp";
import { NAV_ENTRIES, type NavEntry } from "../config/landing-content";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { useContinuousCanvas } from "./ContinuousCanvas";
import { useSmoothScroll } from "./SmoothScrollProvider";

interface LandingNavbarProps {
  activeHref: string;
  mode?: "landing" | "subpage";
}

export default function LandingNavbar({
  activeHref,
  mode = "landing",
}: LandingNavbarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isHiddenOnScroll, setIsHiddenOnScroll] = useState(false);
  const [previewEntry, setPreviewEntry] = useState<NavEntry>(NAV_ENTRIES[0]);
  const [announcement, setAnnouncement] = useState("");
  const reducedMotion = useReducedMotion();
  const { isDarkSurface } = useContinuousCanvas();
  const { scrollTo } = useSmoothScroll();
  const router = useRouter();

  const panelId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const dividerRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const previewBoxRef = useRef<HTMLDivElement>(null);
  const secondaryRef = useRef<HTMLDivElement>(null);
  const toggleBtnRef = useRef<HTMLButtonElement>(null);
  const lineTopRef = useRef<HTMLSpanElement>(null);
  const lineBottomRef = useRef<HTMLSpanElement>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const isOpenRef = useRef(false);
  const focusInsideRef = useRef(false);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      const active = NAV_ENTRIES.find((item) => item.href === activeHref) || NAV_ENTRIES[0];
      setPreviewEntry(active);
    }
  }, [isOpen, activeHref]);

  useEffect(() => {
    if (reducedMotion) return;
    ensureGsapPlugins();

    const container = containerRef.current;
    const body = bodyRef.current;
    const divider = dividerRef.current;
    const scrim = scrimRef.current;
    const previewBox = previewBoxRef.current;
    const secondary = secondaryRef.current;
    const lineTop = lineTopRef.current;
    const lineBottom = lineBottomRef.current;

    if (!container || !body || !divider || !scrim || !lineTop || !lineBottom) return;

    const mm = gsap.matchMedia();

    mm.add(
      {
        isDesktop: "(min-width: 768px)",
        isMobile: "(max-width: 767px)",
      },
      (context) => {
        const isDesktop = Boolean(context.conditions?.isDesktop);
        const closedWidth = isDesktop ? 548 : Math.min(window.innerWidth - 28, 412);
        const closedHeight = isDesktop ? 52 : 48;
        const expandedWidth = isDesktop ? Math.min(720, window.innerWidth - 48) : window.innerWidth - 24;
        const expandedHeight = isDesktop
          ? Math.max(380, Math.min(460, Math.round(window.innerHeight * 0.5)))
          : Math.min(520, Math.round(window.innerHeight * 0.72));

        gsap.set(container, { width: closedWidth, height: closedHeight });
        gsap.set(body, { autoAlpha: 0, pointerEvents: "none" });
        gsap.set(divider, { scaleX: 0, transformOrigin: "left center" });
        gsap.set(scrim, { autoAlpha: 0, pointerEvents: "none" });
        if (previewBox) gsap.set(previewBox, { opacity: 0, y: 12 });
        if (secondary) gsap.set(secondary, { opacity: 0, y: 8 });

        const linkTexts = container.querySelectorAll<HTMLElement>("[data-nav-link-text]");
        gsap.set(linkTexts, { yPercent: 110 });

        const tl = gsap.timeline({
          paused: true,
          defaults: { ease: "power4.inOut" },
          onReverseComplete: () => {
            gsap.set(body, { autoAlpha: 0, pointerEvents: "none" });
            gsap.set(scrim, { autoAlpha: 0, pointerEvents: "none" });
          },
        });

        tl.set(scrim, { pointerEvents: "auto" }, 0)
          .set(body, { autoAlpha: 1, pointerEvents: "auto" }, 0)
          .to(scrim, { autoAlpha: 1, duration: 0.34, ease: "power2.out" }, 0)
          .to(lineTop, { y: 3, rotate: 45, duration: 0.32, ease: "power3.inOut" }, 0)
          .to(lineBottom, { y: -3, rotate: -45, duration: 0.32, ease: "power3.inOut" }, 0)
          .to(
            container,
            {
              width: expandedWidth,
              height: expandedHeight,
              duration: 0.5,
              ease: "power4.inOut",
            },
            0
          )
          .to(divider, { scaleX: 1, duration: 0.36, ease: "power3.out" }, 0.16)
          .to(
            linkTexts,
            {
              yPercent: 0,
              duration: 0.4,
              stagger: 0.032,
              ease: "power3.out",
            },
            0.18
          );

        if (previewBox) {
          tl.to(previewBox, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out" }, 0.24);
        }

        if (secondary) {
          tl.to(secondary, { opacity: 1, y: 0, duration: 0.3, ease: "power3.out" }, 0.28);
        }

        tlRef.current = tl;
        if (isOpenRef.current) {
          tl.progress(1);
        }

        return () => {
          tl.kill();
          tlRef.current = null;
        };
      }
    );

    const onResize = () => {
      if (!isOpenRef.current) {
        const isDesktop = window.innerWidth >= 768;
        gsap.set(container, {
          width: isDesktop ? 548 : Math.min(window.innerWidth - 28, 412),
          height: isDesktop ? 52 : 48,
        });
      }
    };
    window.addEventListener("resize", onResize);

    return () => {
      window.removeEventListener("resize", onResize);
      mm.revert();
    };
  }, [reducedMotion]);

  const openMenu = useCallback(() => {
    setIsOpen(true);
    setIsHiddenOnScroll(false);
    setAnnouncement("Navigation menu opened");
    if (!reducedMotion && tlRef.current) {
      tlRef.current.play();
    }
  }, [reducedMotion]);

  const closeMenu = useCallback(
    (restoreFocus = false) => {
      setIsOpen(false);
      setAnnouncement("Navigation menu closed");
      if (!reducedMotion && tlRef.current) {
        tlRef.current.reverse();
      }
      if (restoreFocus) {
        requestAnimationFrame(() => toggleBtnRef.current?.focus());
      }
    },
    [reducedMotion]
  );

  const toggleMenu = useCallback(() => {
    if (isOpenRef.current) {
      closeMenu(false);
    } else {
      openMenu();
    }
  }, [openMenu, closeMenu]);

  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu(true);
        return;
      }

      if (event.key === "Tab" && containerRef.current) {
        const focusables = Array.from(
          containerRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);

        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, closeMenu]);

  useEffect(() => {
    let lastY = window.scrollY;
    let anchorY = window.scrollY;
    let ticking = false;

    const evaluate = () => {
      ticking = false;
      const y = window.scrollY;

      if (isOpenRef.current || focusInsideRef.current || y < 140) {
        setIsHiddenOnScroll(false);
        anchorY = y;
        lastY = y;
        return;
      }

      const directionChanged =
        (y > lastY && lastY <= anchorY) || (y < lastY && lastY >= anchorY);
      if (directionChanged) {
        anchorY = y;
      }

      const deltaFromAnchor = y - anchorY;
      if (deltaFromAnchor > 34) {
        setIsHiddenOnScroll(true);
      } else if (deltaFromAnchor < -24) {
        setIsHiddenOnScroll(false);
      }

      lastY = y;
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(evaluate);
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleAnchorClick = (event: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (href.startsWith("#")) {
      event.preventDefault();
      closeMenu(false);
      if (mode === "subpage") {
        router.push(`/${href}`);
        return;
      }
      scrollTo(href, { offset: 0 });
    } else {
      closeMenu(false);
    }
  };

  // Adaptive polarity: when expanded always dark obsidian panel; when closed adapts to light/dark canvas with subtle lower opacity
  const useDarkChrome = isOpen || isDarkSurface;
  const barBackground = isOpen
    ? "rgba(24, 24, 24, 0.96)"
    : isDarkSurface
      ? "rgba(24, 24, 24, 0.68)"
      : "rgba(246, 245, 243, 0.72)";
  const barBorder = isOpen
    ? "rgba(246, 245, 243, 0.14)"
    : isDarkSurface
      ? "rgba(246, 245, 243, 0.14)"
      : "rgba(21, 21, 21, 0.1)";
  const primaryText = useDarkChrome ? "#F6F5F3" : "#151515";
  const mutedText = useDarkChrome ? "#A5A5A5" : "#686866";
  // The menu toggle is the one solid, inverse-colour control in the bar.
  const pillBg = useDarkChrome ? "#F6F5F3" : "#151515";
  const pillFg = useDarkChrome ? "#151515" : "#F6F5F3";

  return (
    <>
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      <div
        ref={scrimRef}
        aria-hidden="true"
        onClick={() => closeMenu(false)}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 45,
          backgroundColor: "rgba(0, 0, 0, 0.34)",
          opacity: reducedMotion && isOpen ? 1 : 0,
          pointerEvents: reducedMotion && isOpen ? "auto" : "none",
          visibility: reducedMotion && isOpen ? "visible" : "hidden",
        }}
      />

      <div
        ref={wrapperRef}
        onFocusCapture={() => {
          focusInsideRef.current = true;
          setIsHiddenOnScroll(false);
        }}
        onBlurCapture={(event) => {
          if (!wrapperRef.current?.contains(event.relatedTarget as Node)) {
            focusInsideRef.current = false;
          }
        }}
        style={{
          position: "fixed",
          top: "14px",
          left: "50%",
          zIndex: 50,
          transform: `translate3d(-50%, ${isHiddenOnScroll && !isOpen ? "-96px" : "0px"}, 0)`,
          transition: reducedMotion
            ? "none"
            : "transform 340ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        <nav
          ref={containerRef}
          aria-label="Primary landing navigation"
          style={{
            backgroundColor: barBackground,
            color: primaryText,
            border: `1px solid ${barBorder}`,
            borderRadius: "8px",
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
            transition: reducedMotion
              ? "none"
              : "background-color 280ms ease, color 280ms ease, border-color 280ms ease",
            ...(reducedMotion
              ? {
                  width: isOpen ? "min(720px, calc(100vw - 24px))" : "min(548px, calc(100vw - 28px))",
                  height: isOpen ? "min(460px, 70dvh)" : "52px",
                }
              : { width: "min(548px, calc(100vw - 28px))", height: "52px" }),
          }}
        >
          {/* Compact persistent top bar (~52px desktop, ~48px mobile) */}
          <div
            className="flex h-[48px] shrink-0 items-center justify-between gap-2.5 px-3.5 md:h-[52px] md:px-4"
          >
            <a
              href={mode === "subpage" ? "/" : "#arrival"}
              onClick={(e) =>
                mode === "subpage" ? closeMenu(false) : handleAnchorClick(e, "#arrival")
              }
              className="flex min-w-0 items-center gap-2 whitespace-nowrap rounded-[4px] py-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/icon-192.png" alt="" width={26} height={26} className="h-[26px] w-[26px] shrink-0 rounded-full" />
              <span className="flex items-baseline gap-1.5">
                <span
                  className="text-[13px] font-semibold tracking-[-0.015em]"
                  style={{ color: primaryText }}
                >
                  Study in Germany
                </span>
                <span
                  className="hidden text-[12px] font-normal min-[1536px]:inline"
                  style={{ color: mutedText }}
                >
                  by Idrees
                </span>
              </span>
            </a>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {/* Service links: plain text with a hover underline (desktop). Mobile keeps them in the menu. */}
              <nav aria-label="Services" className="mr-1 hidden items-center gap-5 md:flex">
                {[
                  { href: "/tracker", label: "Visa tracker" },
                  { href: "/german-classes", label: "German classes" },
                ].map(({ href, label }) => (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => closeMenu(false)}
                    className="group relative inline-flex min-h-[32px] items-center text-[12.5px] font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
                    style={{ color: primaryText }}
                  >
                    {label}
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-[5px] h-px origin-left scale-x-0 bg-current transition-transform duration-300 ease-out group-hover:scale-x-100 motion-reduce:transition-none"
                    />
                  </Link>
                ))}
              </nav>

              <button
                ref={toggleBtnRef}
                type="button"
                onClick={toggleMenu}
                aria-expanded={isOpen}
                aria-controls={panelId}
                aria-label={isOpen ? "Close navigation menu" : "Open navigation menu"}
                className="inline-flex min-h-[34px] items-center gap-2.5 rounded-[6px] px-3.5 text-[12.5px] font-semibold transition-[transform,opacity] duration-200 hover:opacity-90 active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current motion-reduce:transition-none"
                style={{ color: pillFg, backgroundColor: pillBg }}
              >
                <span>{isOpen ? "Close" : "Menu"}</span>
                <span
                  aria-hidden="true"
                  className="relative flex h-2.5 w-3.5 flex-col justify-between"
                >
                  <span
                    ref={lineTopRef}
                    className="block h-[1.5px] w-full transition-colors"
                    style={{
                      backgroundColor: pillFg,
                      ...(reducedMotion
                        ? { transform: isOpen ? "translateY(4.5px) rotate(45deg)" : "none" }
                        : {}),
                    }}
                  />
                  <span
                    ref={lineBottomRef}
                    className="block h-[1.5px] w-full transition-colors"
                    style={{
                      backgroundColor: pillFg,
                      ...(reducedMotion
                        ? { transform: isOpen ? "translateY(-4.5px) rotate(-45deg)" : "none" }
                        : {}),
                    }}
                  />
                </span>
              </button>
            </div>
          </div>

          {/* Expanded editorial morph body */}
          <div
            id={panelId}
            ref={bodyRef}
            aria-hidden={!isOpen}
            className="flex min-h-0 flex-1 flex-col overflow-y-auto md:overflow-hidden"
            style={
              reducedMotion
                ? { display: isOpen ? "flex" : "none" }
                : { opacity: 0, visibility: "hidden", pointerEvents: "none" }
            }
          >
            <div
              ref={dividerRef}
              className="mx-4 h-[1px] shrink-0 bg-[#2A2A2A] md:mx-5"
            />

            <div className="grid min-h-0 flex-1 grid-cols-1 gap-6 px-4 py-4 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] md:px-5 md:py-5">
              <ul className="flex flex-col justify-between gap-1">
                {NAV_ENTRIES.map((item) => {
                  const isActive = activeHref === item.href;
                  return (
                    <li key={item.href} className="overflow-hidden">
                      <a
                        href={mode === "subpage" ? `/${item.href}` : item.href}
                        onClick={(e) => handleAnchorClick(e, item.href)}
                        onMouseEnter={() => setPreviewEntry(item)}
                        onFocus={() => setPreviewEntry(item)}
                        tabIndex={isOpen ? 0 : -1}
                        className="sig-focus-dark group flex items-baseline justify-between gap-3 rounded-[4px] py-1.5 transition-colors hover:text-[#F6F5F3]"
                      >
                        <span
                          data-nav-link-text
                          className="flex items-baseline gap-3.5"
                        >
                          <span
                            className="sig-tabular text-[12px] font-semibold"
                            style={{ color: isActive ? "#C83228" : "#7C7C79" }}
                          >
                            {item.index}
                          </span>
                          <span
                            className="text-[20px] leading-[26px] font-semibold tracking-[-0.02em] transition-transform duration-300 group-hover:translate-x-1 md:text-[24px] md:leading-[30px]"
                            style={{ color: isActive ? "#F6F5F3" : "#D6D5D2" }}
                          >
                            {item.label}
                          </span>
                        </span>
                      </a>
                    </li>
                  );
                })}
              </ul>

              <div
                ref={previewBoxRef}
                className="hidden min-h-0 flex-col justify-between md:flex"
              >
                <div className="relative flex-1 overflow-hidden rounded-[6px] border border-[#2A2A2A] bg-[#121212]">
                  <Image
                    key={previewEntry.href}
                    src={previewEntry.asset.src}
                    alt={previewEntry.asset.alt}
                    fill
                    sizes="300px"
                    className="object-cover object-center"
                  />
                </div>
                <div className="mt-2.5 flex items-baseline justify-between gap-2 text-[12px] text-[#A5A5A5]">
                  <span className="font-medium text-[#F6F5F3]">{previewEntry.label}</span>
                  <span>{previewEntry.note}</span>
                </div>
              </div>
            </div>

            <div
              ref={secondaryRef}
              className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[#2A2A2A] px-4 py-3 text-[12px] text-[#A5A5A5] md:px-5"
            >
              <a
                href={`https://wa.me/${whatsappSupport.phone}`}
                target="_blank"
                rel="noopener noreferrer"
                tabIndex={isOpen ? 0 : -1}
                className="sig-focus-dark inline-flex items-center gap-2 transition-colors hover:text-[#F6F5F3]"
              >
                <WhatsAppBrandIcon size={16} />
                WhatsApp {whatsappSupport.displayPhone}
              </a>
              <a
                href={WHATSAPP_CHANNELS[0].href}
                target="_blank"
                rel="noopener noreferrer"
                tabIndex={isOpen ? 0 : -1}
                className="sig-focus-dark transition-colors hover:text-[#F6F5F3]"
              >
                Updates channel
              </a>
            </div>
          </div>
        </nav>
      </div>
    </>
  );
}
