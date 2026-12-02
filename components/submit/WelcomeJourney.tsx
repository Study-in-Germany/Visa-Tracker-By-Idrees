"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import GermanFlagBar from "@/components/ui/GermanFlagBar";
import Icon from "@/components/ui/Icon";

export interface WelcomeJourneyData {
  name: string;
  publicId: string;
  consulate: string;
  statusLabel: string;
  submittedAt: string;
  accessCode?: string;
  email?: string;
  emailConfirmationSent?: boolean;
}

const CONFETTI_KEY = "vt.welcome.confetti";
const CONFETTI_COLORS = ["#DD0000", "#FFCE00", "#111111", "#2F7D5B", "#E9E4D8"];

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (key: string, value: string) =>
    navigator.clipboard
      ?.writeText(value)
      .then(() => {
        setCopied(key);
        setTimeout(() => setCopied((c) => (c === key ? null : c)), 1600);
      })
      .catch(() => {});
  return { copied, copy };
}

/** Confetti plays once per submission: a refresh restores the page but not the animation. */
function Confetti({ seed }: { seed: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    try {
      if (sessionStorage.getItem(CONFETTI_KEY) === seed) return;
      sessionStorage.setItem(CONFETTI_KEY, seed);
    } catch {}
    setOn(true);
    const t = setTimeout(() => setOn(false), 5200);
    return () => clearTimeout(t);
  }, [seed]);

  const pieces = useMemo(
    () =>
      Array.from({ length: 44 }, (_, i) => {
        const r = (n: number) => {
          const x = Math.sin(i * 97.13 + n * 12.9898) * 43758.5453;
          return x - Math.floor(x);
        };
        return {
          left: `${Math.round(r(1) * 100)}%`,
          delay: `${(r(2) * 0.9).toFixed(2)}s`,
          dur: `${(2.6 + r(3) * 1.8).toFixed(2)}s`,
          drift: `${Math.round((r(4) - 0.5) * 160)}px`,
          spin: `${Math.round(240 + r(5) * 600)}deg`,
          w: 6 + Math.round(r(6) * 6),
          h: 10 + Math.round(r(7) * 8),
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          round: i % 5 === 0,
        };
      }),
    []
  );
  if (!on) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden="true">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="wj-confetti"
          style={
            {
              left: p.left,
              width: p.w,
              height: p.round ? p.w : p.h,
              background: p.color,
              borderRadius: p.round ? "999px" : "1px",
              animationDelay: p.delay,
              animationDuration: p.dur,
              "--drift": p.drift,
              "--spin": p.spin,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

/** Deterministic barcode derived from the tracking ID (decorative; the ID itself is real text beside it). */
function Barcode({ value }: { value: string }) {
  const bars = useMemo(() => {
    const out: { x: number; w: number }[] = [];
    let x = 0;
    for (let i = 0; i < value.length * 3; i++) {
      const c = value.charCodeAt(i % value.length) + i * 7;
      const w = 1 + (c % 3);
      out.push({ x, w });
      x += w + 1 + ((c >> 2) % 2);
    }
    return { out, width: x };
  }, [value]);
  return (
    <svg viewBox={`0 0 ${bars.width} 34`} className="h-8 w-full" preserveAspectRatio="none" aria-hidden="true">
      {bars.out.map((b, i) => (
        <rect key={i} x={b.x} y={0} width={b.w} height={34} fill="currentColor" />
      ))}
    </svg>
  );
}

function FlightPath() {
  return (
    <svg viewBox="0 0 320 70" className="h-[70px] w-full" fill="none" aria-hidden="true">
      <path
        d="M8 58 C 70 8, 150 8, 200 34 S 290 60, 312 18"
        stroke="currentColor"
        strokeOpacity="0.35"
        strokeWidth="1.5"
        strokeDasharray="3 6"
        strokeLinecap="round"
      />
      <path
        className="wj-draw"
        d="M8 58 C 70 8, 150 8, 200 34 S 290 60, 312 18"
        stroke="#FFCE00"
        strokeWidth="2"
        strokeLinecap="round"
        pathLength={1}
      />
      <circle cx="8" cy="58" r="4" fill="currentColor" />
      <circle cx="312" cy="18" r="5" fill="#DD0000" className="wj-pop" />
    </svg>
  );
}

export default function WelcomeJourney({
  data,
  onSubmitAnother,
}: {
  data: WelcomeJourneyData;
  onSubmitAnother: () => void;
}) {
  const { copied, copy } = useCopy();
  const [reveal, setReveal] = useState(false);
  const first = data.name.trim().split(/\s+/)[0] || "there";
  const prefix = data.publicId.split("-").slice(0, 2).join("·");
  const date = new Date(data.submittedAt);
  const dateLabel = Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

  return (
    <div className="wj relative min-h-[100dvh] overflow-x-hidden bg-paper text-ink-900">
      <style>{CSS}</style>
      <Confetti seed={data.publicId} />
      <GermanFlagBar />

      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 pt-[calc(env(safe-area-inset-top)+16px)] sm:px-8">
        <span className="text-[13px] font-semibold tracking-wide">
          VISA TRACKER <span className="font-normal text-mute">· Study in Germany</span>
        </span>
        <Link href="/overview" className="text-[13px] font-medium text-mute hover:text-ink-900">
          Skip
        </Link>
      </header>

      <main className="mx-auto grid max-w-6xl gap-10 px-5 pb-[calc(env(safe-area-inset-bottom)+120px)] pt-8 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-16 lg:pb-16 lg:pt-14">
        {/* Ticket first on phones: it is the thing people screenshot. */}
        <section className="order-1 lg:order-2" aria-label="Your journey ticket">
          <div className="wj-ticket-wrap wj-rise" style={{ animationDelay: "120ms" }}>
            <article className="wj-ticket relative text-white">
              <span className="absolute inset-y-0 left-0 grid w-[7px] grid-rows-3" aria-hidden="true">
                <i className="bg-black" />
                <i className="bg-[#DD0000]" />
                <i className="bg-[#FFCE00]" />
              </span>

              <div className="px-6 pb-5 pt-6 sm:px-8">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/50">Journey pass</p>
                    <p className="mt-1 text-[13px] text-white/70">{prefix}</p>
                  </div>
                  <div className="wj-stamp" aria-hidden="true">
                    <span>Cleared</span>
                    <b>{data.consulate.slice(0, 3).toUpperCase()}</b>
                  </div>
                </div>

                <div className="mt-5 flex items-end justify-between gap-4 text-white">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.2em] text-white/50">From</p>
                    <p className="text-2xl font-semibold leading-none sm:text-3xl">{data.consulate}</p>
                  </div>
                  <div className="min-w-0 flex-1 text-white/90">
                    <FlightPath />
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] uppercase tracking-[0.2em] text-white/50">To</p>
                    <p className="text-2xl font-semibold leading-none sm:text-3xl">Germany</p>
                  </div>
                </div>

                <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4">
                  <div className="col-span-2">
                    <dt className="text-[10px] uppercase tracking-[0.2em] text-white/50">Passenger</dt>
                    <dd className="mt-0.5 truncate text-lg font-medium">{data.name}</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] uppercase tracking-[0.2em] text-white/50">Entry</dt>
                    <dd className="mt-0.5 flex items-center gap-1.5 text-sm font-medium">
                      <span className="h-2 w-2 rounded-full bg-[#4ADE80]" /> Active
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] uppercase tracking-[0.2em] text-white/50">Stage</dt>
                    <dd className="mt-0.5 text-sm font-medium">{data.statusLabel}</dd>
                  </div>
                  {dateLabel && (
                    <div>
                      <dt className="text-[10px] uppercase tracking-[0.2em] text-white/50">Boarded</dt>
                      <dd className="mt-0.5 text-sm font-medium">{dateLabel}</dd>
                    </div>
                  )}
                </dl>
              </div>

              <div className="wj-perf" aria-hidden="true" />

              <div className="px-6 pb-6 pt-5 sm:px-8">
                <p className="text-[10px] uppercase tracking-[0.2em] text-white/50">Tracking ID</p>
                <div className="mt-1 flex items-center justify-between gap-3">
                  <p className="select-all break-all font-mono text-[26px] font-semibold leading-tight tracking-[0.04em] sm:text-3xl">
                    {data.publicId}
                  </p>
                  <button
                    type="button"
                    onClick={() => copy("id", data.publicId)}
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border border-white/25 px-3.5 text-[13px] font-medium text-white transition hover:bg-white/10 active:scale-95"
                    aria-label="Copy Tracking ID"
                  >
                    <Icon name={copied === "id" ? "check" : "copy"} size={14} />
                    {copied === "id" ? "Copied" : "Copy"}
                  </button>
                </div>
                <div className="mt-4 text-white/80">
                  <Barcode value={data.publicId} />
                </div>
              </div>
            </article>
          </div>
        </section>

        <section className="order-2 lg:order-1">
          <p className="wj-rise text-[12px] font-semibold uppercase tracking-[0.22em] text-[#B8860B] dark:text-[#FFCE00]" style={{ animationDelay: "40ms" }}>
            You&rsquo;re officially on the tracker
          </p>
          <h1
            className="wj-rise mt-3 text-[40px] font-semibold leading-[1.02] tracking-[-0.03em] sm:text-[56px]"
            style={{ animationDelay: "100ms" }}
          >
            Welcome aboard,
            <br />
            {first}!
          </h1>
          <p className="wj-rise mt-3 font-serif text-xl italic text-ink-700 sm:text-2xl" style={{ animationDelay: "180ms" }}>
            Germany awaits. Your journey starts here.
          </p>
          <p className="wj-rise mt-5 max-w-[34rem] text-[15px] leading-relaxed text-mute sm:text-base" style={{ animationDelay: "240ms" }}>
            From your first application to your next big milestone, we&rsquo;re here to help you follow every step.
            {data.email
              ? data.emailConfirmationSent
                ? ` A welcome email is on its way to ${data.email}.`
                : ` We'll email ${data.email} as soon as we can.`
              : ""}
          </p>

          <div className="wj-rise mt-7 hidden flex-wrap gap-3 lg:flex" style={{ animationDelay: "300ms" }}>
            <Actions />
          </div>

          <div className="wj-rise mt-8 max-w-[34rem] border-t border-line pt-5" style={{ animationDelay: "360ms" }}>
            {data.accessCode ? (
              <>
                <p className="text-[13px] font-semibold">Save your access code</p>
                <p className="mt-1 text-[13px] leading-relaxed text-mute">
                  It&rsquo;s shown only once and works with your Tracking ID to sign in
                  {data.email ? " — or skip it and use a 6-digit code sent to your email." : "."}
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <code className="flex-1 truncate rounded-lg bg-paper-sunk px-3 py-2.5 font-mono text-[15px] font-semibold tracking-wider">
                    {reveal ? data.accessCode : "••••-••••-••••"}
                  </code>
                  <button type="button" className="btn-secondary !min-h-[42px] !px-3 !text-xs" onClick={() => setReveal((v) => !v)}>
                    {reveal ? "Hide" : "Reveal"}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary !min-h-[42px] !px-3 !text-xs"
                    onClick={() => copy("code", data.accessCode!)}
                  >
                    {copied === "code" ? "Copied" : "Copy"}
                  </button>
                </div>
              </>
            ) : (
              <p className="text-[13px] text-mute">Sign in anytime with your Tracking ID and access code.</p>
            )}
            <button type="button" onClick={onSubmitAnother} className="mt-4 text-[13px] font-medium text-mute underline-offset-4 hover:text-ink-900 hover:underline">
              Submit another journey
            </button>
          </div>
        </section>
      </main>

      {/* Phone: native-style sticky action bar. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-[rgb(var(--chrome))]/95 px-5 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-md flex-col gap-2">
          <Actions stacked />
        </div>
      </div>
    </div>
  );
}

function Actions({ stacked = false }: { stacked?: boolean }) {
  return (
    <>
      <Link
        href="/login?next=/dashboard"
        prefetch={false}
        className={`btn-primary !min-h-[50px] justify-center !px-6 ${stacked ? "w-full" : ""}`}
      >
        Explore my dashboard <Icon name="arrowRight" size={16} />
      </Link>
      <Link href="/tracker" className={`btn-secondary !min-h-[50px] justify-center !px-6 ${stacked ? "w-full" : ""}`}>
        View visa tracker
      </Link>
    </>
  );
}

const CSS = `
.wj-rise{opacity:0;transform:translateY(14px);animation:wj-rise .7s cubic-bezier(.2,.8,.2,1) forwards}
@keyframes wj-rise{to{opacity:1;transform:none}}
.wj-ticket-wrap{perspective:900px}
.wj-ticket{background:#0c0c0d;border-radius:20px;overflow:hidden;box-shadow:0 30px 60px -30px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.06);transform:rotate(-1.2deg);max-width:520px;margin-inline:auto;}
.wj-perf{position:relative;border-top:2px dashed rgba(255,255,255,.18);margin:0 18px}
.wj-perf::before,.wj-perf::after{content:'';position:absolute;top:-12px;width:22px;height:22px;border-radius:999px;background:rgb(var(--paper))}
.wj-perf::before{left:-29px}.wj-perf::after{right:-29px}
.wj-stamp{display:grid;place-items:center;width:64px;height:64px;border:2px solid #FFCE00;border-radius:999px;color:#FFCE00;transform:rotate(-14deg);opacity:0;animation:wj-stamp .5s .9s cubic-bezier(.3,1.6,.5,1) forwards;text-align:center;line-height:1}
.wj-stamp span{font-size:8px;letter-spacing:.2em;text-transform:uppercase;margin-top:12px}
.wj-stamp b{font-size:16px;letter-spacing:.08em;margin-bottom:12px}
@keyframes wj-stamp{from{opacity:0;transform:rotate(-30deg) scale(2)}to{opacity:.95;transform:rotate(-14deg) scale(1)}}
.wj-draw{stroke-dasharray:1;stroke-dashoffset:1;animation:wj-draw 1.6s .5s ease-out forwards}
@keyframes wj-draw{to{stroke-dashoffset:0}}
.wj-pop{transform-origin:312px 18px;transform:scale(0);animation:wj-pop .4s 1.9s cubic-bezier(.3,1.6,.5,1) forwards}
@keyframes wj-pop{to{transform:scale(1)}}
.wj-confetti{position:absolute;top:-24px;opacity:0;animation-name:wj-fall;animation-timing-function:cubic-bezier(.2,.6,.4,1);animation-fill-mode:forwards}
@keyframes wj-fall{0%{opacity:1;transform:translate3d(0,0,0) rotate(0)}100%{opacity:0;transform:translate3d(var(--drift),105vh,0) rotate(var(--spin))}}
@media (prefers-reduced-motion:reduce){
 .wj-rise{animation:none;opacity:1;transform:none}
 .wj-stamp{animation:none;opacity:.95}
 .wj-draw{animation:none;stroke-dashoffset:0}
 .wj-pop{animation:none;transform:none}
 .wj-confetti{display:none}
}
`;
