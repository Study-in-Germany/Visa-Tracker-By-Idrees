"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import WhatsAppBrandIcon from "@/components/whatsapp/WhatsAppBrandIcon";
import {
  CONTACT_CATEGORIES,
  CONTACT_LIMITS,
  EMAIL_PATTERN,
} from "@/lib/contact/constants";
import { buildWhatsAppUrl } from "@/lib/contact/whatsapp";
import { useReducedMotion } from "../hooks/useReducedMotion";

type Field = "name" | "email" | "subject" | "message";
type Errors = Partial<Record<Field, string>>;
type Phase = "idle" | "sending" | "sent";

const L = CONTACT_LIMITS;
const HAIR = "rgba(246,245,243,0.16)";
const MUTED = "#A5A5A5";
const CREAM = "#F6F5F3";
const ERROR = "#FF8A7A";
const ease = [0.22, 1, 0.36, 1] as const;

const newKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID().replace(/-/g, "")
    : `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;

function validate(v: { name: string; email: string; subject: string; message: string }, needEmail: boolean): Errors {
  const e: Errors = {};
  const name = v.name.trim();
  if (name.length < L.nameMin) e.name = "Please tell us your name.";
  else if (name.length > L.nameMax) e.name = `Keep your name under ${L.nameMax} characters.`;

  const email = v.email.trim();
  if (needEmail || email) {
    if (!email) e.email = "We need your email so we can reply.";
    else if (email.length > L.emailMax || !EMAIL_PATTERN.test(email)) e.email = "That email address doesn't look right.";
  }
  const subject = v.subject.trim();
  if (subject.length < L.subjectMin) e.subject = "Add a short subject.";
  else if (subject.length > L.subjectMax) e.subject = `Keep the subject under ${L.subjectMax} characters.`;

  const message = v.message.trim();
  if (message.length < L.messageMin) e.message = `Write at least ${L.messageMin} characters.`;
  else if (message.length > L.messageMax) e.message = `Keep your message under ${L.messageMax} characters.`;
  return e;
}

/** 923486587556 -> +92 348 6587556 (display only; the link itself always uses the raw digits). */
const formatPhone = (digits: string) => {
  const d = digits.replace(/\D/g, "");
  return d.length >= 11 ? `+${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5)}` : `+${d}`;
};

const MailIcon = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <rect x="2.5" y="4.5" width="15" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
    <path d="m3 6 7 5 7-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" strokeLinejoin="miter" />
  </svg>
);

/** Underlined text input: the line draws in on focus, turns red on error. */
function Line({ error }: { error?: string }) {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 block h-px" style={{ background: HAIR }}>
      <span
        className="absolute inset-x-0 bottom-0 h-[2px] origin-left scale-x-0 transition-transform duration-500 ease-out group-focus-within:scale-x-100 motion-reduce:transition-none"
        style={{ background: error ? ERROR : "#F6F5F3", transform: error ? "scaleX(1)" : undefined }}
      />
    </span>
  );
}

function Row({
  label,
  htmlFor,
  children,
  last,
}: {
  label: string;
  htmlFor?: string;
  children: React.ReactNode;
  last?: boolean;
}) {
  return (
    <div
      className="grid grid-cols-1 gap-x-8 gap-y-2 py-5 md:grid-cols-[6.5rem_minmax(0,1fr)] md:items-start md:py-6"
      style={{ borderTop: `1px solid ${HAIR}`, borderBottom: last ? `1px solid ${HAIR}` : undefined }}
    >
      <label
        htmlFor={htmlFor}
        id={htmlFor ? undefined : `${label}-label`}
        className="pt-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] md:pt-2.5"
        style={{ color: MUTED }}
      >
        {label}
      </label>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

const inputCls =
  "peer block w-full bg-transparent pb-2.5 pt-1 text-[18px] font-medium leading-[1.35] tracking-[-0.01em] placeholder:font-normal placeholder:opacity-45 !outline-none md:text-[21px]";

export default function ContactExperience({ whatsappPhone }: { whatsappPhone: string }) {
  const reduced = useReducedMotion();
  const [v, setV] = useState({ name: "", email: "", subject: "", message: "" });
  const [category, setCategory] = useState<string>("GENERAL");
  const [honey, setHoney] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [phase, setPhase] = useState<Phase>("idle");
  const [serverError, setServerError] = useState("");
  const [sentTo, setSentTo] = useState({ name: "", email: "" });

  const startedAt = useRef(Date.now());
  const keyRef = useRef(newKey());
  const formRef = useRef<HTMLFormElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const chipRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const chipRowRef = useRef<HTMLDivElement>(null);

  const set = (k: Field, val: string) => {
    setV((p) => ({ ...p, [k]: val }));
    if (errors[k]) setErrors((p) => ({ ...p, [k]: undefined }));
    if (serverError) setServerError("");
  };

  // Auto-growing message box.
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 132), 380)}px`;
  }, [v.message, phase]);

  const waUrl = useMemo(
    () => buildWhatsAppUrl({ name: v.name, category, subject: v.subject, message: v.message }, whatsappPhone),
    [v.name, v.subject, v.message, category, whatsappPhone]
  );

  const focusFirst = (errs: Errors) => {
    const order: Field[] = ["name", "email", "subject", "message"];
    const first = order.find((k) => errs[k]);
    if (first) formRef.current?.querySelector<HTMLElement>(`[data-field="${first}"]`)?.focus();
  };

  const onWhatsApp = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const errs = validate(v, false);
    // Email is optional for WhatsApp.
    delete errs.email;
    if (Object.keys(errs).length) {
      e.preventDefault();
      setErrors(errs);
      focusFirst(errs);
    }
    // Otherwise the link opens WhatsApp with the message ready. Nothing is stored or marked as sent.
  };

  const selectCategory = (value: string, idx: number) => {
    setCategory(value);
    chipRefs.current[idx]?.scrollIntoView({ block: "nearest", inline: "center", behavior: reduced ? "auto" : "smooth" });
  };

  const onChipKey = (e: React.KeyboardEvent, idx: number) => {
    const n = CONTACT_CATEGORIES.length;
    let next = idx;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (idx + 1) % n;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (idx - 1 + n) % n;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = n - 1;
    else return;
    e.preventDefault();
    selectCategory(CONTACT_CATEGORIES[next].value, next);
    chipRefs.current[next]?.focus();
  };

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (phase === "sending") return;
    const errs = validate(v, true);
    setErrors(errs);
    if (Object.keys(errs).length) return focusFirst(errs);

    setPhase("sending");
    setServerError("");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: v.name,
          email: v.email,
          category,
          subject: v.subject,
          message: v.message,
          idempotencyKey: keyRef.current,
          website: honey,
          startedAt: startedAt.current,
        }),
      });
      if (res.ok) {
        setSentTo({ name: v.name.trim(), email: v.email.trim() });
        setPhase("sent");
        return;
      }
      const data = (await res.json().catch(() => null)) as { error?: unknown } | null;
      const fieldErrors = typeof data?.error === "object" && data.error ? (data.error as { fieldErrors?: Record<string, string[]> }).fieldErrors : undefined;
      if (res.status === 400 && fieldErrors) {
        const next: Errors = {};
        (["name", "email", "subject", "message"] as Field[]).forEach((k) => {
          if (fieldErrors[k]?.[0]) next[k] = fieldErrors[k][0];
        });
        setErrors(next);
        setServerError(Object.keys(next).length ? "" : "Please check your details and try again.");
        focusFirst(next);
      } else {
        setServerError(typeof data?.error === "string" ? data.error : "We couldn't send your message. Please try again, or continue on WhatsApp.");
      }
      setPhase("idle");
    } catch {
      setServerError("We couldn't reach the server. Check your connection and try again, or continue on WhatsApp.");
      setPhase("idle");
    }
  }

  function writeAnother() {
    setV({ name: "", email: "", subject: "", message: "" });
    setCategory("GENERAL");
    setErrors({});
    setHoney("");
    keyRef.current = newKey();
    startedAt.current = Date.now();
    setPhase("idle");
  }

  const sending = phase === "sending";
  const rise = (delay = 0) => ({
    initial: reduced ? false : ({ opacity: 0, y: 22 } as const),
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: "0px 0px -10% 0px" },
    transition: { duration: 0.7, delay, ease },
  });

  return (
    <section
      id="contact"
      aria-labelledby="contact-heading"
      className="relative scroll-mt-0 pb-20 pt-24 md:py-28 [&_*:focus-visible]:![box-shadow:none]"
      style={{ color: CREAM, backgroundColor: reduced ? "#181818" : undefined }}
    >
      <div className="sig-container">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-16">
          {/* Editorial side */}
          <div className="lg:col-span-4">
            <div className="lg:sticky lg:top-28">
              <motion.p {...rise(0)} className="sig-eyebrow" style={{ color: MUTED }}>
                06 / CONTACT
              </motion.p>
              <motion.h2
                {...rise(0.06)}
                id="contact-heading"
                className="mt-4 text-[clamp(2rem,3.5vw,3.1rem)] font-semibold leading-[1.06] tracking-[-0.03em] [text-wrap:balance]"
              >
                Good things start with a conversation.
              </motion.h2>
              <motion.p {...rise(0.12)} className="mt-5 max-w-[32ch] text-[16px] leading-[1.6] md:text-[17px]" style={{ color: MUTED }}>
                Questions about Germany? Something on your mind? We&rsquo;re listening.
              </motion.p>

              {/* What each button does: gives the left column a job and keeps the form itself uncluttered. */}
              <motion.dl {...rise(0.18)} className="mt-12 hidden max-w-[34ch] space-y-6 lg:block">
                <div className="flex gap-4">
                  <dt className="mt-0.5 shrink-0" style={{ color: MUTED }}><MailIcon size={20} /><span className="sr-only">By email</span></dt>
                  <dd className="text-[14px] leading-[1.55]" style={{ color: MUTED }}>
                    <span className="block font-semibold" style={{ color: "#F6F5F3" }}>By email</span>
                    Your message goes straight to our team, and we reply to the address you give.
                  </dd>
                </div>
                <div className="flex gap-4">
                  <dt className="mt-0.5 shrink-0"><WhatsAppBrandIcon size={20} /><span className="sr-only">On WhatsApp</span></dt>
                  <dd className="text-[14px] leading-[1.55]" style={{ color: MUTED }}>
                    <span className="block font-semibold" style={{ color: "#F6F5F3" }}>On WhatsApp</span>
                    Opens a chat with {formatPhone(whatsappPhone)} and your message ready. You press send.
                  </dd>
                </div>
              </motion.dl>
            </div>
          </div>

          {/* Composer */}
          <motion.div {...rise(0.1)} className="min-w-0 lg:col-span-8">
            <AnimatePresence mode="wait" initial={false}>
              {phase === "sent" ? (
                <motion.div
                  key="sent"
                  role="status"
                  aria-live="polite"
                  initial={reduced ? false : { opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduced ? 0 : 0.6, ease }}
                  className="flex min-h-[420px] flex-col justify-center py-12"
                  style={{ borderTop: `1px solid ${HAIR}`, borderBottom: `1px solid ${HAIR}` }}
                >
                  <svg width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden="true">
                    <motion.circle
                      cx="28" cy="28" r="26" stroke="currentColor" strokeWidth="1.5"
                      initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }}
                      transition={{ duration: reduced ? 0 : 0.8, ease }}
                    />
                    <motion.path
                      d="m17 29 8 8 14-17" stroke="#F6F5F3" strokeWidth="2.2" strokeLinecap="square"
                      initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }}
                      transition={{ duration: reduced ? 0 : 0.5, delay: reduced ? 0 : 0.55, ease }}
                    />
                  </svg>
                  <h3 className="mt-7 text-[clamp(1.7rem,3vw,2.4rem)] font-semibold leading-[1.1] tracking-[-0.025em]">
                    Message sent{sentTo.name ? `, ${sentTo.name.split(" ")[0]}` : ""}.
                  </h3>
                  <p className="mt-3 max-w-[42ch] text-[16px] leading-[1.6]" style={{ color: MUTED }}>
                    It&rsquo;s with us now. We&rsquo;ll reply to <span className="break-all" style={{ color: "#F6F5F3" }}>{sentTo.email}</span>.
                  </p>
                  <button
                    type="button"
                    onClick={writeAnother}
                    className="mt-8 inline-flex min-h-11 w-fit items-center text-[15px] font-semibold underline decoration-current/30 underline-offset-[6px] transition-colors hover:decoration-current focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current"
                  >
                    Write another message
                  </button>
                </motion.div>
              ) : (
                <motion.form
                  key="form"
                  ref={formRef}
                  onSubmit={onSubmit}
                  noValidate
                  aria-busy={sending}
                  initial={false}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: reduced ? 0 : 0.35, ease }}
                  className="relative"
                >
                  <div className={`transition-opacity duration-500 ${sending ? "pointer-events-none opacity-50" : ""}`}>
                    <Row label="To">
                      <p className="pb-2.5 pt-1 text-[18px] font-medium leading-[1.35] tracking-[-0.01em] md:text-[21px]">
                        Study in Germany by Idress
                      </p>
                    </Row>

                    <Row label="From" htmlFor="contact-name">
                      <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
                        <div>
                          <div className="group relative">
                            <input
                              id="contact-name" data-field="name" name="name" type="text" value={v.name}
                              onChange={(e) => set("name", e.target.value)}
                              placeholder="Your name" autoComplete="name" enterKeyHint="next" maxLength={L.nameMax + 20}
                              aria-invalid={!!errors.name} aria-describedby={errors.name ? "contact-name-err" : undefined}
                              className={inputCls}
                            />
                            <Line error={errors.name} />
                          </div>
                          {errors.name && <p id="contact-name-err" role="alert" className="mt-2 text-[13px]" style={{ color: ERROR }}>{errors.name}</p>}
                        </div>
                        <div>
                          <div className="group relative">
                            <input
                              id="contact-email" data-field="email" name="email" type="email" value={v.email}
                              onChange={(e) => set("email", e.target.value)}
                              placeholder="you@email.com" autoComplete="email" inputMode="email" enterKeyHint="next"
                              autoCapitalize="none" autoCorrect="off" spellCheck={false}
                              aria-label="Your email address" aria-invalid={!!errors.email} aria-describedby={errors.email ? "contact-email-err" : undefined}
                              className={inputCls}
                            />
                            <Line error={errors.email} />
                          </div>
                          {errors.email && <p id="contact-email-err" role="alert" className="mt-2 text-[13px]" style={{ color: ERROR }}>{errors.email}</p>}
                        </div>
                      </div>
                    </Row>

                    <Row label="About">
                      <div
                        ref={chipRowRef}
                        role="radiogroup"
                        aria-labelledby="About-label"
                        className="-mx-5 flex snap-x scroll-px-5 gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0 [&::-webkit-scrollbar]:hidden"
                      >
                        {CONTACT_CATEGORIES.map((c, i) => {
                          const on = category === c.value;
                          return (
                            <button
                              key={c.value}
                              ref={(el) => { chipRefs.current[i] = el; }}
                              type="button"
                              role="radio"
                              aria-checked={on}
                              tabIndex={on ? 0 : -1}
                              onClick={() => selectCategory(c.value, i)}
                              onKeyDown={(e) => onChipKey(e, i)}
                              className="relative min-h-10 shrink-0 snap-start rounded-[6px] px-3.5 text-[14px] font-medium transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F6F5F3] motion-reduce:transition-none"
                              style={{
                                color: on ? "#151515" : "#F6F5F3",
                                border: `1px solid ${on ? "transparent" : HAIR}`,
                                // Reduced motion keeps the same selected look without the sliding highlight.
                                background: on && reduced ? "#F6F5F3" : undefined,
                              }}
                            >
                              {on && !reduced && (
                                <motion.span
                                  layoutId="contact-chip"
                                  aria-hidden="true"
                                  className="absolute -inset-px rounded-[6px] bg-[#F6F5F3]"
                                  transition={{ type: "spring", stiffness: 520, damping: 40 }}
                                />
                              )}
                              <span className="relative">{c.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </Row>

                    <Row label="Subject" htmlFor="contact-subject">
                      <div className="group relative">
                        <input
                          id="contact-subject" data-field="subject" name="subject" type="text" value={v.subject}
                          onChange={(e) => set("subject", e.target.value)}
                          placeholder="What is this about?" enterKeyHint="next" maxLength={L.subjectMax + 30}
                          aria-invalid={!!errors.subject} aria-describedby={errors.subject ? "contact-subject-err" : undefined}
                          className={inputCls}
                        />
                        <Line error={errors.subject} />
                      </div>
                      {errors.subject && <p id="contact-subject-err" role="alert" className="mt-2 text-[13px]" style={{ color: ERROR }}>{errors.subject}</p>}
                    </Row>

                    <Row label="Message" htmlFor="contact-message" last>
                      <div className="group relative">
                        <textarea
                          ref={areaRef}
                          id="contact-message" data-field="message" name="message" value={v.message}
                          onChange={(e) => set("message", e.target.value)}
                          placeholder="Write your message here…" rows={4} data-lenis-prevent
                          aria-invalid={!!errors.message} aria-describedby={`contact-message-meta${errors.message ? " contact-message-err" : ""}`}
                          className={`${inputCls} resize-none`}
                        />
                        <Line error={errors.message} />
                      </div>
                      <div id="contact-message-meta" className="mt-2 flex items-start justify-between gap-4 text-[13px]">
                        <span role={errors.message ? "alert" : undefined} id="contact-message-err" style={{ color: errors.message ? ERROR : "transparent" }}>
                          {errors.message ?? " "}
                        </span>
                        <span className="sig-tabular shrink-0" style={{ color: v.message.length > L.messageMax ? ERROR : MUTED }}>
                          {v.message.length}/{L.messageMax}
                        </span>
                      </div>
                    </Row>

                    {/* Honeypot: invisible to people, tempting to bots. */}
                    <div aria-hidden="true" className="absolute -left-[9999px] top-0 h-0 w-0 overflow-hidden">
                      <label>
                        Website
                        <input type="text" name="website" tabIndex={-1} autoComplete="off" value={honey} onChange={(e) => setHoney(e.target.value)} />
                      </label>
                    </div>
                  </div>

                  {/* Two ways to send the same message */}
                  <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4 pb-[env(safe-area-inset-bottom)]">
                    <button
                      type="submit"
                      disabled={sending}
                      aria-disabled={sending}
                      className="group relative inline-flex h-[52px] w-full items-center justify-center gap-2.5 overflow-hidden rounded-[6px] bg-[#F6F5F3] px-6 text-[15px] font-semibold text-[#151515] transition-colors hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[#F6F5F3] disabled:cursor-wait sm:h-12 sm:w-auto sm:min-w-[172px]"
                    >
                      <span className="relative flex h-[18px] w-[18px] items-center justify-center" aria-hidden="true">
                        {sending && !reduced ? (
                          <motion.svg
                            width="18" height="18" viewBox="0 0 20 20" fill="none"
                            animate={{ x: [0, 10], opacity: [1, 0] }}
                            transition={{ duration: 0.9, repeat: Infinity, ease: "easeIn" }}
                          >
                            <path d="M3 10 17 3l-4 14-3.5-5.5L3 10Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="miter" />
                          </motion.svg>
                        ) : (
                          <span className="transition-transform duration-300 group-hover:-translate-y-0.5 motion-reduce:transition-none"><MailIcon /></span>
                        )}
                      </span>
                      <span>{sending ? "Sending…" : "Send by email"}</span>
                      {sending && (
                        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[2px] overflow-hidden bg-[#151515]/10">
                          <span className="block h-full w-1/3 bg-[#151515] motion-safe:animate-[sig-send_1.1s_ease-in-out_infinite]" />
                        </span>
                      )}
                    </button>

                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={onWhatsApp}
                      className="group inline-flex h-[52px] w-full items-center justify-center gap-2.5 rounded-[6px] px-6 text-[15px] font-semibold transition-colors hover:bg-[#25D366]/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[#25D366] sm:h-12 sm:w-auto"
                      style={{ border: "1px solid rgba(246,245,243,0.3)", color: "#F6F5F3" }}
                    >
                      <WhatsAppBrandIcon size={20} />
                      <span>Continue on WhatsApp</span>
                    </a>
                  </div>

                  <div aria-live="polite" className="mt-4 min-h-[1.5rem] text-[13px] leading-[1.5]">
                    {serverError ? (
                      <p role="alert" style={{ color: ERROR }}>{serverError}</p>
                    ) : (
                      <p className="lg:hidden" style={{ color: MUTED }}>
                        Write it once, then choose. WhatsApp opens with your message ready and you press send.
                      </p>
                    )}
                  </div>
                </motion.form>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
