"use client";

import Image from "next/image";
import { ArrowRightIcon, ArrowUpRightIcon } from "../components/LandingIcons";
import MagneticButton from "@/components/landing/animations/MagneticButton";
import WhatsAppBrandIcon from "@/components/whatsapp/WhatsAppBrandIcon";
import {
  GERMAN_CLASSES_PAGE_COPY,
  LANDING_PHOTOS,
} from "@/components/landing/config/landing-content";
import ContinuousCanvas from "@/components/landing/layout/ContinuousCanvas";
import LandingNavbar from "@/components/landing/layout/LandingNavbar";
import SmoothScrollProvider from "@/components/landing/layout/SmoothScrollProvider";
import FooterExperience from "@/components/landing/sections/FooterExperience";
import GermanEnrollmentForm from "@/components/landing/sections/GermanEnrollmentForm";
import TeacherGallery from "@/components/landing/sections/TeacherGallery";
import LanguageJourney from "@/components/landing/sections/LanguageJourney";
import LiveCohorts from "@/components/landing/sections/LiveCohorts";
import type { Teacher } from "@/components/landing/config/teacher-stories";

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#151515]";

function ZoomLogo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="10" fill="#0B5CFF" />
      <path d="M9 18a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3Z" fill="#fff" />
      <path d="m32 21.2 6.2-4.3a1 1 0 0 1 1.6.8v12.6a1 1 0 0 1-1.6.8L32 26.8Z" fill="#fff" />
    </svg>
  );
}

function GermanClassesContent({ teachers }: { teachers: Teacher[] }) {
  const heroPhoto = LANDING_PHOTOS.germanClassEditorial;
  const levels = GERMAN_CLASSES_PAGE_COPY.levels;

  return (
    <div className="sig-page-enter relative w-full">
      <LandingNavbar activeHref="#german-classes" mode="subpage" />

      <main className="pb-24 pt-[84px] md:pb-32 md:pt-[96px]">
        <div className="sig-container">
          {/* Hero */}
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch lg:gap-12">
            <div className="flex flex-col justify-center lg:col-span-5">
              <p data-page-clip className="sig-eyebrow text-[#686866]">
                {GERMAN_CLASSES_PAGE_COPY.eyebrow}
              </p>
              <h1 data-page-clip className="sig-section-title mt-4 text-[#151515]">
                {GERMAN_CLASSES_PAGE_COPY.headline}
              </h1>
              <p data-page-clip className="sig-lead mt-5 max-w-[44ch] text-[#686866]">
                {GERMAN_CLASSES_PAGE_COPY.intro}
              </p>
              <div data-page-clip className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <MagneticButton href="#enroll" variant="pill-dark">
                    <span>Enroll now</span>
                    <ArrowRightIcon size={15} />
                  </MagneticButton>
                  <MagneticButton href="#stories" variant="outline" scrollOffset={-96}>
                    <span>Meet your teachers</span>
                  </MagneticButton>
                </div>
                <a
                  href={GERMAN_CLASSES_PAGE_COPY.whatsappDirectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`group inline-flex h-12 items-center gap-2.5 text-[15px] font-semibold text-[#151515] ${focusRing}`}
                >
                  <WhatsAppBrandIcon size={20} />
                  <span className="underline decoration-[#151515]/25 underline-offset-4 transition-colors group-hover:decoration-[#151515]">
                    Ask about the next batch
                  </span>
                  <ArrowUpRightIcon size={14} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </a>
              </div>
            </div>

            <div
              className="relative aspect-[4/3] w-full overflow-hidden rounded-[10px] bg-[#E8E6E1] lg:col-span-7 lg:aspect-auto lg:h-[min(560px,calc(100vh-150px))] lg:min-h-[400px]"
            >
              <Image
                src={heroPhoto.src}
                alt={heroPhoto.alt}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 780px"
                className="object-cover object-[50%_40%]"
              />
            </div>
          </div>

          {/* Product information strip */}
          <div
            data-page-clip
            className="mt-8 grid grid-cols-1 divide-y divide-[#151515]/12 border-y border-[#151515]/12 md:grid-cols-3 md:divide-x md:divide-y-0"
          >
            <div className="flex items-center gap-4 py-5 md:pr-6">
              <ZoomLogo />
              <p className="text-[15px] font-semibold text-[#151515]">
                Live classes on Zoom
                <span className="block text-[13px] font-normal text-[#686866]">Join from anywhere</span>
              </p>
            </div>

            <div className="flex items-center gap-4 py-5 md:px-6">
              <ol className="flex items-center" aria-label="Levels A1, A2 and B1">
                {levels.map((l, i) => (
                  <li key={l.level} className="flex items-center">
                    <span className="flex h-9 min-w-[2.75rem] items-center justify-center rounded-[6px] border border-[#151515] px-2 text-[14px] font-semibold text-[#151515] first:bg-[#151515] first:text-white">
                      {l.level}
                    </span>
                    {i < levels.length - 1 && <span aria-hidden="true" className="h-px w-4 bg-[#151515]/40" />}
                  </li>
                ))}
              </ol>
              <p className="text-[13px] text-[#686866]">Beginner to intermediate</p>
            </div>

            <a
              href={GERMAN_CLASSES_PAGE_COPY.whatsappDirectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`group flex items-center gap-4 py-5 md:pl-6 ${focusRing}`}
            >
              <WhatsAppBrandIcon size={28} />
              <p className="text-[15px] font-semibold text-[#151515]">
                Enroll on WhatsApp
                <span className="block text-[13px] font-normal text-[#686866]">Batch dates and direct enrollment</span>
              </p>
              <ArrowUpRightIcon size={14} className="ml-auto text-[#686866] transition-colors group-hover:text-[#151515]" />
            </a>
          </div>

          <LanguageJourney />

          <LiveCohorts />

          {/* Teacher spotlights & student stories */}
          <TeacherGallery teachers={teachers} />

          {/* Enrollment */}
          <section
            id="enroll"
            aria-label="Enrollment"
            className="mt-24 scroll-mt-28 overflow-hidden rounded-[12px] bg-[#181818] text-[#F6F5F3] md:mt-32"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12">
              <div className="flex flex-col p-8 md:p-12 lg:col-span-5">
                <h2 className="text-[clamp(1.9rem,3.2vw,2.8rem)] font-semibold leading-[1.05] tracking-[-0.03em]">
                  Your German journey starts here.
                </h2>
                <p className="mt-4 max-w-[38ch] text-[15px] leading-[1.6] text-[#A5A5A5]">
                  Choose your level and connect with us on WhatsApp for upcoming batch dates and enrollment details.
                </p>
                <div className="relative mt-8 hidden aspect-[4/3] w-full overflow-hidden rounded-[8px] lg:block">
                  <Image
                    src={LANDING_PHOTOS.cologneLibrary.src}
                    alt={LANDING_PHOTOS.cologneLibrary.alt}
                    fill
                    sizes="40vw"
                    className="object-cover object-center"
                  />
                </div>
                <p className="mt-6 inline-flex items-center gap-2 text-[14px] text-[#D8D7D3] lg:mt-auto lg:pt-6">
                  <WhatsAppBrandIcon size={18} />
                  WhatsApp: {GERMAN_CLASSES_PAGE_COPY.directPhone}
                </p>
              </div>
              <div className="border-t border-white/10 p-8 md:p-12 lg:col-span-7 lg:border-l lg:border-t-0">
                <GermanEnrollmentForm />
              </div>
            </div>
          </section>
        </div>
      </main>

      <FooterExperience />
    </div>
  );
}

export default function GermanClassesClient({ teachers }: { teachers: Teacher[] }) {
  return (
    <SmoothScrollProvider>
      <ContinuousCanvas>
        <GermanClassesContent teachers={teachers} />
      </ContinuousCanvas>
    </SmoothScrollProvider>
  );
}
