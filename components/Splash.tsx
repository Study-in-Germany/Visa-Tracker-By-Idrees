"use client";

import { useEffect, useState } from "react";
import { LogoMark } from "./Logo";

/** Standalone PWA launch splash shown once per session, then fades out. */
export default function Splash() {
  const [phase, setPhase] = useState<"gone" | "show" | "fade">("gone");

  useEffect(() => {
    const isStandalone =
      typeof window !== "undefined" &&
      (window.matchMedia("(display-mode: standalone)").matches || (window.navigator as { standalone?: boolean }).standalone === true);
    if (!isStandalone) return;

    let seen = false;
    try {
      seen = sessionStorage.getItem("vt.splash") === "1";
      sessionStorage.setItem("vt.splash", "1");
    } catch {}
    if (seen) return;

    setPhase("show");
    const t1 = setTimeout(() => setPhase("fade"), 220);
    const t2 = setTimeout(() => setPhase("gone"), 450);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  if (phase === "gone") return null;
  return (
    <div className={`fixed inset-0 z-critical grid place-items-center bg-paper transition-opacity duration-200 ${phase === "fade" ? "opacity-0" : "opacity-100"}`} role="status" aria-label="Loading Visa Tracker">
      <div className="flex flex-col items-center gap-3">
        <LogoMark size={52} className="animate-[splash-pop_0.35s_ease-out]" />
        <div className="text-center">
          <p className="text-base font-semibold text-ink-900">Visa Tracker</p>
          <p className="text-xs text-mute">by Idrees</p>
        </div>
        <div className="h-0.5 w-24 overflow-hidden rounded-full bg-line">
          <div className="h-full w-1/2 animate-[splash-bar_0.9s_ease-in-out_infinite] rounded-full bg-ink-900" />
        </div>
      </div>
    </div>
  );
}
