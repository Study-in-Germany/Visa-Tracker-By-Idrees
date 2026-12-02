"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ApiError, apiFetch, jsonInit } from "@/lib/api";
import { REVIEW_LIMITS } from "@/lib/german/validation";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { teacherHref } from "../config/teacher-stories";
import { NavLink, PendingLabel } from "../ui/ButtonFeedback";
import TeacherPortrait from "./TeacherPortrait";

interface Props {
  teacher: { name: string; slug: string; image?: string; imageAlt?: string; headline?: string };
}

const ease = [0.22, 1, 0.36, 1] as const;
const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151515]";

function newKey() {
  const k = (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, "");
  return k.length >= 16 ? k : k.padEnd(16, "x");
}

export default function ReviewForm({ teacher }: Props) {
  const reduced = useReducedMotion();
  const draftKey = `german-review-draft:${teacher.slug}`;
  const [name, setName] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [content, setContent] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ id: string } | null>(null);
  const startedAt = useRef(Date.now());
  const key = useRef(newKey());
  const hydrated = useRef(false);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const firstName = teacher.name.replace(/^(sir|miss|ms|mr|mrs)\s+/i, "").split(" ")[0];
  const sirName = /^sir\s/i.test(teacher.name) ? `Sir ${firstName}` : teacher.name;

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(draftKey);
      if (raw) {
        const d = JSON.parse(raw);
        setName(d.name ?? "");
        setContent(d.content ?? "");
        setAnonymous(Boolean(d.anonymous));
      }
    } catch {
      /* ignore */
    }
    hydrated.current = true;
  }, [draftKey]);
  useEffect(() => {
    if (!hydrated.current || done) return;
    try {
      sessionStorage.setItem(draftKey, JSON.stringify({ name, content, anonymous }));
    } catch {
      /* ignore */
    }
  }, [name, content, anonymous, draftKey, done]);

  // The writing area grows with the text instead of scrolling inside itself.
  useLayoutEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [content, done]);

  const len = content.trim().length;
  const tooShort = len < REVIEW_LIMITS.contentMin;
  const signed = !anonymous && name.trim().length > 0;

  const publish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (tooShort) {
      setError(`Please write a little more — at least ${REVIEW_LIMITS.contentMin} characters.`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await apiFetch<{ ok: boolean; review?: { id: string } }>(
        "/api/german/reviews",
        jsonInit("POST", {
          teacherSlug: teacher.slug,
          name: signed ? name.trim() : undefined,
          content,
          idempotencyKey: key.current,
          website,
          startedAt: startedAt.current,
        })
      );
      if (!res.ok || !res.review) throw new ApiError("We couldn't save your review. Please try again.", 500);
      try {
        sessionStorage.removeItem(draftKey);
      } catch {
        /* ignore */
      }
      setDone({ id: res.review.id }); // shown only after the server confirmed the save
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 0
          ? "You seem to be offline. Your words are safe here — try again when you're back online."
          : err instanceof ApiError
            ? err.message
            : "We couldn't save your review. Your words are still here — please try again."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="review-heading" className="mx-auto w-full max-w-[640px]">
      <NavLink
        href={teacherHref(teacher.slug)}
        className={`inline-flex min-h-11 items-center text-[14px] font-semibold text-[#686866] hover:text-[#151515] ${focusRing}`}
        icon={
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="order-first">
            <path d="M10 3L5 8l5 5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        }
      >
        {teacher.name}
      </NavLink>

      <AnimatePresence mode="wait" initial={false}>
        {!done ? (
          <motion.div
            key="form"
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: reduced ? 0 : 0.4, ease }}
            className="mt-4 text-center"
          >
            <div className="mx-auto w-14">
              <TeacherPortrait teacher={teacher} sizes="56px" className="!aspect-square !rounded-full" />
            </div>
            <p className="mt-3 text-[15px] font-semibold leading-snug text-[#151515]">
              {teacher.name}
              <span className="block text-[13px] font-normal text-[#686866]">{teacher.headline ?? "German language teacher"}</span>
            </p>
            <h1 id="review-heading" className="mx-auto mt-6 max-w-[20ch] text-[clamp(1.7rem,3.4vw,2.4rem)] font-semibold leading-[1.1] tracking-[-0.03em] text-[#151515] [text-wrap:balance]">
              What was learning with {sirName} like?
            </h1>
            <p className="mx-auto mt-3 max-w-[42ch] text-[15px] leading-[1.6] text-[#686866]">
              Write it like a note to your teacher. It could help someone begin their own German journey.
            </p>

            <form onSubmit={publish} noValidate className="mt-8 text-left">
              <label htmlFor="rv-name" className="block text-[13px] font-semibold text-[#151515]">
                Your name <span className="font-normal text-[#686866]">(optional)</span>
              </label>
              <input
                id="rv-name"
                value={anonymous ? "" : name}
                onChange={(e) => setName(e.target.value)}
                maxLength={REVIEW_LIMITS.nameMax}
                autoComplete="name"
                disabled={anonymous}
                placeholder={anonymous ? "Posting anonymously" : "How should we sign it?"}
                className="sig-field mt-2 h-12 w-full rounded-[8px] px-4 text-[16px] text-[#151515] placeholder:text-[#9a9a97]"
              />
              <label className="mt-1 inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-[14px] text-[#2a2a29]">
                <input
                  type="checkbox"
                  checked={anonymous}
                  onChange={(e) => setAnonymous(e.target.checked)}
                  className={`h-4 w-4 accent-[#151515] ${focusRing}`}
                />
                Post anonymously
              </label>

              <label htmlFor="rv-content" className="mt-3 block text-[13px] font-semibold text-[#151515]">
                Your review
              </label>
              <textarea
                ref={taRef}
                id="rv-content"
                value={content}
                onChange={(e) => {
                  setContent(e.target.value);
                  if (error) setError("");
                }}
                rows={8}
                maxLength={REVIEW_LIMITS.contentMax + 200}
                aria-invalid={Boolean(error)}
                aria-describedby="rv-help"
                placeholder="What did you enjoy about the classes? How did the teaching style help you?"
                className="sig-field mt-2 block min-h-[220px] w-full resize-none scroll-mb-40 rounded-[8px] px-4 py-3.5 text-[17px] leading-[1.7] text-[#151515] placeholder:text-[#9a9a97]"
              />
              {/* Honeypot — invisible to people */}
              <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                <label>
                  Website
                  <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
                </label>
              </div>
              <div className="mt-2 flex items-center justify-between gap-4 text-[12px] text-[#686866]">
                <span id="rv-help">{signed ? "Your name and review will be public." : "Your review will be public and anonymous."}</span>
                <span className={`sig-tabular ${len > REVIEW_LIMITS.contentMax ? "text-[#8c2019]" : ""}`}>
                  {len.toLocaleString("en-US")} / {REVIEW_LIMITS.contentMax.toLocaleString("en-US")}
                </span>
              </div>

              {error ? (
                <p role="alert" className="mt-4 rounded-[8px] border border-[#C83228]/30 bg-[#C83228]/5 px-4 py-3 text-[14px] text-[#8c2019]">
                  {error}
                </p>
              ) : null}

              <div className="sticky bottom-0 z-10 -mx-4 mt-6 flex items-center gap-4 bg-[#F6F5F3] px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 md:static md:mx-0 md:bg-transparent md:p-0">
                <button
                  type="submit"
                  disabled={busy || len > REVIEW_LIMITS.contentMax}
                  aria-busy={busy}
                  className={`inline-flex h-12 flex-1 items-center justify-center rounded-[6px] bg-[#151515] px-7 text-[14px] font-semibold text-white transition-colors hover:bg-[#2a2a29] disabled:cursor-not-allowed disabled:opacity-60 md:flex-none ${focusRing}`}
                >
                  <PendingLabel pending={busy} pendingLabel="Publishing…">
                    {error && !tooShort ? "Try again" : "Publish review"}
                  </PendingLabel>
                </button>
                <NavLink
                  href={teacherHref(teacher.slug)}
                  className={`inline-flex min-h-11 items-center px-1 text-[14px] font-semibold text-[#686866] hover:text-[#151515] ${focusRing}`}
                >
                  Cancel
                </NavLink>
              </div>
            </form>
          </motion.div>
        ) : (
          <motion.div
            key="done"
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0 : 0.5, ease }}
            className="mt-10 text-center"
            role="status"
          >
            <svg width="96" height="40" viewBox="0 0 96 40" fill="none" aria-hidden="true" className="mx-auto">
              <motion.path
                d="M4 24 C 16 8, 26 36, 38 20 S 62 6, 90 18"
                stroke="#C83228"
                strokeWidth="3"
                strokeLinecap="round"
                initial={reduced ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: reduced ? 0 : 1, ease }}
              />
              <motion.circle
                cx="90"
                cy="18"
                r="3.5"
                fill="#C83228"
                initial={reduced ? false : { scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ duration: reduced ? 0 : 0.3, delay: reduced ? 0 : 0.9 }}
              />
            </svg>
            <h1 className="mt-5 text-[clamp(1.8rem,3.6vw,2.8rem)] font-semibold leading-[1.08] tracking-[-0.03em] text-[#151515]">
              Your story is now part of ours.
            </h1>
            <p className="mt-3 text-[16px] leading-[1.6] text-[#686866]">Thank you for sharing your experience.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              {/* Full navigation on purpose: loads the freshly revalidated profile. */}
              <NavLink
                hard
                href={`${teacherHref(teacher.slug)}?r=${encodeURIComponent(done.id)}#stories`}
                className={`inline-flex h-12 items-center rounded-[6px] bg-[#151515] px-6 text-[14px] font-semibold text-white transition-colors hover:bg-[#2a2a29] ${focusRing}`}
              >
                View your review
              </NavLink>
              <NavLink
                hard
                href={teacherHref(teacher.slug)}
                className={`inline-flex h-12 items-center rounded-[6px] border border-[#151515] px-6 text-[14px] font-semibold text-[#151515] transition-colors hover:bg-[#151515] hover:text-white ${focusRing}`}
              >
                Back to {sirName}
              </NavLink>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
