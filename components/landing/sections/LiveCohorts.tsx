"use client";

import { motion } from "framer-motion";
import WhatsAppBrandIcon from "@/components/whatsapp/WhatsAppBrandIcon";
import { GERMAN_CLASSES_PAGE_COPY } from "../config/landing-content";
import { useReducedMotion } from "../hooks/useReducedMotion";

type Line = { who: "teacher" | "student"; de: string; en: string; mark?: string };

const CHAT: Line[] = [
  { who: "teacher", de: "Wie heißt du?", en: "What's your name?" },
  { who: "student", de: "Ich heiße Ali. Ich komme aus Lahore.", en: "I'm Ali. I come from Lahore.", mark: "komme aus" },
  { who: "teacher", de: "Und was studierst du?", en: "And what do you study?", mark: "studierst" },
  { who: "student", de: "Ich studiere Informatik.", en: "I study computer science.", mark: "studiere" },
];

const SCENES = [
  ["University", "Wo ist das Sekretariat?", "Where is the office?"],
  ["Accommodation", "Ist das Zimmer noch frei?", "Is the room still available?"],
  ["Travelling", "Einmal nach Berlin, bitte.", "One ticket to Berlin, please."],
  ["Shopping", "Was kostet das?", "How much is this?"],
  ["Introductions", "Ich komme aus Pakistan.", "I come from Pakistan."],
];

const DAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

function Mark({ text, mark }: { text: string; mark?: string }) {
  if (!mark || !text.includes(mark)) return <>{text}</>;
  const [a, b] = text.split(mark);
  return (
    <>
      {a}
      <mark className="bg-transparent font-semibold text-inherit underline decoration-[#C83228] decoration-2 underline-offset-4">{mark}</mark>
      {b}
    </>
  );
}

function ZoomLogo() {
  return (
    <svg width="26" height="26" viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="10" fill="#0B5CFF" />
      <path d="M9 18a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3Z" fill="#fff" />
      <path d="m32 21.2 6.2-4.3a1 1 0 0 1 1.6.8v12.6a1 1 0 0 1-1.6.8L32 26.8Z" fill="#fff" />
    </svg>
  );
}

function Row({ n, title, line, children }: { n: string; title: string; line: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-8 border-t border-[#151515] py-10 md:py-14 lg:grid-cols-12 lg:gap-14">
      <div className="lg:col-span-5">
        <p className="sig-tabular text-[12px] font-semibold tracking-[0.08em] text-[#C83228]">{n}</p>
        <h3 className="mt-3 text-[clamp(1.5rem,2.6vw,2.2rem)] font-semibold leading-[1.1] tracking-[-0.025em] text-[#151515]">{title}</h3>
        <p className="mt-3 max-w-[32ch] text-[15px] leading-[1.55] text-[#686866]">{line}</p>
      </div>
      <div className="lg:col-span-7">{children}</div>
    </div>
  );
}

export default function LiveCohorts() {
  const reduced = useReducedMotion();
  const channel = GERMAN_CLASSES_PAGE_COPY.channels[1].href;
  const appear = (i: number) => ({
    initial: reduced ? false : { opacity: 0, y: 12 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: "-40px" },
    transition: { duration: 0.45, delay: reduced ? 0 : i * 0.3, ease: [0.22, 1, 0.36, 1] as const },
  });

  return (
    <section aria-labelledby="cohorts-heading" className="mt-24 md:mt-32">
      <h2 id="cohorts-heading" className="text-[clamp(1.75rem,3vw,2.6rem)] font-semibold tracking-[-0.025em] text-[#151515]">
        {GERMAN_CLASSES_PAGE_COPY.methodologyHeading}
      </h2>
      <div className="mt-8 md:mt-10">
        <Row n="01" title="Real conversations from day one" line="You speak in every class, starting with your first lesson.">
          <ul className="flex max-w-[460px] flex-col gap-3" aria-label="Example classroom conversation">
            {CHAT.map((m, i) => (
              <motion.li key={i} {...appear(i)} className={m.who === "student" ? "self-end text-right" : "self-start"}>
                <p className={`inline-block rounded-[14px] px-4 py-2.5 text-[16px] leading-[1.4] ${m.who === "student" ? "bg-[#151515] text-white" : "bg-[#E8E6E1] text-[#151515]"}`}>
                  <Mark text={m.de} mark={m.mark} />
                </p>
                <p className="mt-1 px-1 text-[12.5px] text-[#686866]">{m.en}</p>
              </motion.li>
            ))}
            <motion.li {...appear(CHAT.length)} className="flex items-center gap-2 text-[12.5px] text-[#686866]" aria-hidden="true">
              <span className="flex gap-1">
                {[0, 1, 2].map((d) => (
                  <span key={d} className="h-1.5 w-1.5 rounded-full bg-[#C83228] motion-safe:animate-pulse" style={{ animationDelay: `${d * 160}ms` }} />
                ))}
              </span>
              Teacher is speaking
            </motion.li>
          </ul>
        </Row>

        <Row n="02" title="German for real life" line="Every sentence you learn is one you will actually use.">
          <ul className="divide-y divide-[#151515]/12">
            {SCENES.map(([scene, de, en], i) => (
              <motion.li key={scene} {...appear(i * 0.5)} className="grid grid-cols-[7.5rem_1fr] items-baseline gap-4 py-3.5 md:grid-cols-[9rem_1fr]">
                <span className="text-[13px] font-semibold text-[#686866]">{scene}</span>
                <span>
                  <span className="block text-[clamp(1.1rem,1.8vw,1.4rem)] font-medium leading-[1.25] tracking-[-0.015em] text-[#151515]">{de}</span>
                  <span className="mt-0.5 block text-[13px] text-[#686866]">{en}</span>
                </span>
              </motion.li>
            ))}
          </ul>
        </Row>

        <Row n="03" title="Learn together, live" line="Live classes on Zoom. Enroll and get batch dates on WhatsApp.">
          <div className="max-w-[520px]">
            <div className="flex items-center gap-3">
              <ZoomLogo />
              <p className="text-[15px] font-semibold text-[#151515]">
                Live on Zoom <span className="font-normal text-[#686866]">· join from anywhere</span>
              </p>
            </div>
            <div className="mt-5 grid grid-cols-7 gap-1.5 text-center" aria-hidden="true">
              {DAYS.map((d) => (
                <div key={d} className="sig-tabular border-b-2 border-[#151515]/15 pb-2 text-[12px] font-semibold text-[#686866]">{d}</div>
              ))}
            </div>
            <ul className="mt-4 divide-y divide-[#151515]/12 border-y border-[#151515]/12">
              {GERMAN_CLASSES_PAGE_COPY.levels.map((l) => (
                <li key={l.level} className="flex items-center justify-between gap-4 py-3 text-[14px]">
                  <span className="sig-tabular font-semibold text-[#151515]">{l.level}</span>
                  <span className="text-[#686866]">Batch dates shared on WhatsApp</span>
                </li>
              ))}
            </ul>
            <a
              href={channel}
              target="_blank"
              rel="noopener noreferrer"
              className="group mt-5 inline-flex min-h-11 items-center gap-2.5 text-[15px] font-semibold text-[#151515] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151515]"
            >
              <WhatsAppBrandIcon size={20} />
              <span className="underline decoration-[#151515]/25 underline-offset-4 group-hover:decoration-[#151515]">Join the Learn German channel</span>
            </a>
          </div>
        </Row>
      </div>
    </section>
  );
}
