"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { TeacherScreenshot } from "../config/teacher-screenshots";

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151515]";

/** Real student messages as received. Thumbnails open a native modal dialog (Esc, focus trap and arrow keys). */
export default function ScreenshotGallery({ shots, teacherName }: { shots: (TeacherScreenshot & { alt?: string })[]; teacherName: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const lastTrigger = useRef<HTMLElement | null>(null);

  const open = (i: number, el: HTMLElement) => {
    lastTrigger.current = el;
    setActive(i);
  };
  const close = useCallback(() => dialogRef.current?.close(), []);
  const step = useCallback(
    (d: 1 | -1) => setActive((i) => (i === null ? i : (i + d + shots.length) % shots.length)),
    [shots.length]
  );

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (active !== null && !dlg.open) dlg.showModal();
  }, [active]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") step(1);
    else if (e.key === "ArrowLeft") step(-1);
  };

  const current = active !== null ? shots[active] : null;

  return (
    <>
      <ul className="columns-1 gap-5 sm:columns-2 lg:columns-3 [&>li]:mb-5 [&>li]:break-inside-avoid">
        {shots.map((s, i) => (
          <li key={s.src} data-reveal>
            <button
              type="button"
              onClick={(e) => open(i, e.currentTarget)}
              aria-label={`Open student message ${i + 1} of ${shots.length}`}
              className={`block w-full overflow-hidden rounded-[10px] border border-[#151515]/12 bg-[#1b1b1b] transition-transform duration-300 hover:scale-[1.015] motion-reduce:transition-none motion-reduce:hover:scale-100 ${focusRing}`}
            >
              <Image
                src={s.src}
                alt={s.alt ?? `Screenshot of a student's message to ${teacherName}`}
                width={s.width}
                height={s.height}
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                loading="lazy"
                className="h-auto w-full"
              />
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        onClose={() => {
          setActive(null);
          lastTrigger.current?.focus();
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) close();
        }}
        onKeyDown={onKey}
        aria-label={`Student message ${active !== null ? active + 1 : ""} of ${shots.length}`}
        className="m-auto max-h-[92dvh] w-[min(92vw,720px)] overflow-visible rounded-[12px] bg-transparent p-0 backdrop:bg-black/80"
      >
        {current ? (
          <div className="relative">
            <div className="max-h-[84dvh] overflow-auto rounded-[12px] bg-[#1b1b1b]">
              <Image
                src={current.src}
                alt={current.alt ?? `Screenshot of a student's message to ${teacherName}`}
                width={current.width}
                height={current.height}
                sizes="720px"
                className="h-auto w-full"
              />
            </div>
            <div className="mt-3 flex items-center justify-between text-[#F6F5F3]">
              <button type="button" onClick={() => step(-1)} className={`min-h-11 rounded-full px-4 text-[14px] font-semibold hover:bg-white/10 ${focusRing.replace(/#151515/g, "#F6F5F3")}`}>
                Previous
              </button>
              <span className="sig-tabular text-[13px] text-[#A5A5A5]">
                {(active ?? 0) + 1} / {shots.length}
              </span>
              <button type="button" onClick={() => step(1)} className={`min-h-11 rounded-full px-4 text-[14px] font-semibold hover:bg-white/10 ${focusRing.replace(/#151515/g, "#F6F5F3")}`}>
                Next
              </button>
            </div>
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className={`absolute -top-3 -right-3 grid h-11 w-11 place-items-center rounded-full bg-[#F6F5F3] text-[#151515] shadow-lg ${focusRing}`}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
