import type { StaticImageData } from "next/image";
import { COMMUNITY_LINKS } from "@/lib/constants";
import {
  WHATSAPP_CHANNELS,
  WHATSAPP_COMMUNITIES,
  whatsappSupport,
  whatsappSupportUrl,
} from "@/lib/whatsapp";

import heroKoblenzRhine from "@/app/landing-page/assets/hero-koblenz-rhine.webp";
import koblenzStolzenfels from "@/app/landing-page/assets/koblenz-stolzenfels.webp";
import bonnUniversity from "@/app/landing-page/assets/bonn-university.webp";
import tuebingenAula from "@/app/landing-page/assets/tuebingen-aula.webp";
import marburgTown from "@/app/landing-page/assets/marburg-town.webp";
import freiburgStreet from "@/app/landing-page/assets/freiburg-street.webp";
import cologneLibrary from "@/app/landing-page/assets/cologne-library.webp";
import deutscheBahnTrain from "@/app/landing-page/assets/deutsche-bahn-train.webp";
import germanClassroom from "@/app/landing-page/assets/german-classroom.webp";
import humboldtBerlin from "@/app/landing-page/assets/humboldt-berlin.webp";
import trackerOverviewReal from "@/app/landing-page/assets/tracker-overview-real.webp";
import trackerJourneyReal from "@/app/landing-page/assets/tracker-journey-real.webp";
import trackerAnalyticsReal from "@/app/landing-page/assets/tracker-analytics-real.webp";

export interface LandingPhotoAsset {
  src: StaticImageData | string;
  alt: string;
  title: string;
  credit: string;
}

export const LANDING_PHOTOS = {
  heroKoblenz: {
    src: heroKoblenzRhine,
    title: "Koblenz Rhine & Moselle",
    alt: "Aerial view across Koblenz where the Moselle meets the Rhine beneath Ehrenbreitstein Fortress",
    credit: "Holger Weinandt (CC BY SA 4.0)",
  },
  bonnUniversity: {
    src: bonnUniversity,
    title: "University of Bonn",
    alt: "Main academic building and courtyard lawn of the University of Bonn in Germany",
    credit: "Avishai Teicher (CC BY SA 4.0)",
  },
  tuebingenAula: {
    src: tuebingenAula,
    title: "University of Tuebingen",
    alt: "Alte Aula of the University of Tuebingen beside the Neckar river in Germany",
    credit: "Dktue (CC0)",
  },
  marburgTown: {
    src: marburgTown,
    title: "Marburg University Town",
    alt: "Historic hillside houses and university town skyline of Marburg along the Lahn river",
    credit: "Heinrich Stuerzl (CC BY SA 4.0)",
  },
  freiburgStreet: {
    src: freiburgStreet,
    title: "Freiburg im Breisgau",
    alt: "Stone square and historic town architecture in Freiburg im Breisgau, Germany",
    credit: "Joergens.mi (CC BY SA 3.0)",
  },
  cologneLibrary: {
    src: cologneLibrary,
    title: "Cologne Academic Library",
    alt: "Quiet sunlit reading desks and bookshelves inside a German academic library in Cologne",
    credit: "Raimond Spekking (CC BY SA 4.0)",
  },
  deutscheBahn: {
    src: deutscheBahnTrain,
    title: "Regional Rail Across Germany",
    alt: "Red Deutsche Bahn regional passenger train on German railway tracks",
    credit: "Wiki observer (CC BY SA 3.0)",
  },
  germanClassroom: {
    src: germanClassroom,
    title: "Goethe University Lecture Hall",
    alt: "University lecture hall and seating at Goethe University Frankfurt Campus Westend in Germany",
    credit: "Goethe University Frankfurt (CC BY 3.0)",
  },
  humboldtBerlin: {
    src: humboldtBerlin,
    title: "Humboldt University Berlin",
    alt: "Entrance courtyard and Alexander von Humboldt monument at Humboldt University in Berlin",
    credit: "Wikimedia Commons contributor (CC BY SA 4.0)",
  },
  koblenzStolzenfels: {
    src: koblenzStolzenfels,
    title: "Rhine Valley Overlook",
    alt: "Stolzenfels overlooking the Rhine valley near Koblenz, Germany",
    credit: "Holger Weinandt (CC BY SA 4.0)",
  },
  germanClassEditorial: {
    src: "/landing/photography/german-class-editorial.webp",
    title: "Live German Conversation",
    alt: "Students practicing German together around a sunlit seminar table with notebooks and coffee",
    credit: "Study in Germany by Idress",
  },
  studentLifeCampus: {
    src: "/landing/photography/student-life-campus.webp",
    title: "German Campus Courtyard",
    alt: "University students walking across a sunlit historic German sandstone courtyard",
    credit: "Study in Germany by Idress",
  },
  futureEcosystem: {
    src: "/landing/photography/future-ecosystem-editorial.webp",
    title: "Study Pavilion at Dawn",
    alt: "Minimalist glass and concrete German university study pavilion overlooking a European city at dawn",
    credit: "Study in Germany by Idress",
  },
  berlinEveningFooter: {
    src: "/landing/photography/berlin-evening-footer.webp",
    title: "Berlin Twilight",
    alt: "Twilight view of Berlin city architecture along the Spree river with warm window lights",
    credit: "Study in Germany by Idress",
  },
  trackerOverview: {
    src: trackerOverviewReal,
    title: "Embassy Queue Pace",
    alt: "Live Visa Tracker by Idrees overview showing Islamabad and Karachi embassy queue pace",
    credit: "Visa Tracker by Idrees",
  },
  trackerJourney: {
    src: trackerJourneyReal,
    title: "Applicant Journeys",
    alt: "Live Visa Tracker journey directory displaying applicant entries, universities, and stage progress",
    credit: "Visa Tracker by Idrees",
  },
  trackerAnalytics: {
    src: trackerAnalyticsReal,
    title: "Consulate Wait Analytics",
    alt: "Live Visa Tracker analytics screen comparing consulate wait durations and top German universities",
    credit: "Visa Tracker by Idrees",
  },
} satisfies Record<string, LandingPhotoAsset>;

export const DRIFT_WALL_ITEMS = [
  { image: LANDING_PHOTOS.bonnUniversity.src, title: "University of Bonn" },
  { image: LANDING_PHOTOS.cologneLibrary.src, title: "Academic Libraries" },
  { image: LANDING_PHOTOS.germanClassEditorial.src, title: "Student Seminars" },
  { image: LANDING_PHOTOS.humboldtBerlin.src, title: "Humboldt Berlin" },
  { image: LANDING_PHOTOS.deutscheBahn.src, title: "Rail Journeys" },
  { image: LANDING_PHOTOS.marburgTown.src, title: "Marburg Streets" },
  { image: LANDING_PHOTOS.tuebingenAula.src, title: "Tuebingen Aula" },
  { image: LANDING_PHOTOS.freiburgStreet.src, title: "Freiburg Life" },
  { image: LANDING_PHOTOS.studentLifeCampus.src, title: "Campus Courtyards" },
  { image: LANDING_PHOTOS.germanClassroom.src, title: "Lecture Halls" },
  { image: LANDING_PHOTOS.heroKoblenz.src, title: "Rhine & Moselle" },
  { image: LANDING_PHOTOS.koblenzStolzenfels.src, title: "Historic Architecture" },
];

export interface FloatingObjectSpec {
  id: string;
  src: string;
  alt: string;
  desktopPos: {
    top?: string;
    bottom?: string;
    left: string;
    size: number;
    depthLayer: "front" | "mid" | "back";
    baseOpacity?: number;
    rotate: number;
    rotateX: number;
    rotateY: number;
    depth: number;
    floatX: number;
    floatY: number;
    floatRotate: number;
    floatDuration: number;
    phaseDelay: number;
    exitX: number;
    exitY: number;
    exitRotate: number;
    exitDelay: number;
    enterFromX: number;
    enterFromY: number;
  };
  mobileVisible?: boolean;
}

export const HERO_FLOATING_OBJECTS: FloatingObjectSpec[] = [
  {
    id: "brandenburg",
    src: "/landing/objects/obj-brandenburg-gate.webp",
    alt: "Miniature architectural scale model of the Brandenburg Gate",
    desktopPos: {
      top: "14%",
      left: "4.5%",
      size: 104,
      depthLayer: "mid",
      rotate: -5,
      rotateX: 4,
      rotateY: 6,
      depth: 18,
      floatX: 6,
      floatY: 14,
      floatRotate: 3.2,
      floatDuration: 7.4,
      phaseDelay: 0.2,
      exitX: -120,
      exitY: 70,
      exitRotate: -8,
      exitDelay: 0.08,
      enterFromX: -72,
      enterFromY: -24,
    },
    mobileVisible: true,
  },
  {
    id: "graduation-cap",
    src: "/landing/objects/obj-graduation-cap.webp",
    alt: "Charcoal wool academic graduation cap with crimson tassel",
    desktopPos: {
      top: "29%",
      left: "16.5%",
      size: 88,
      depthLayer: "front",
      rotate: 6,
      rotateX: -5,
      rotateY: -5,
      depth: 26,
      floatX: 9,
      floatY: 18,
      floatRotate: 4.5,
      floatDuration: 8.3,
      phaseDelay: 1.5,
      exitX: -165,
      exitY: 50,
      exitRotate: 12,
      exitDelay: 0,
      enterFromX: -88,
      enterFromY: -18,
    },
    mobileVisible: false,
  },
  {
    id: "hallo-card",
    src: "/landing/objects/obj-hallo-card.webp",
    alt: "Letterpress German flashcard reading Hallo",
    desktopPos: {
      top: "52%",
      left: "16.5%",
      size: 76,
      depthLayer: "mid",
      rotate: -7,
      rotateX: 5,
      rotateY: 7,
      depth: 21,
      floatX: 7,
      floatY: 12,
      floatRotate: 3.8,
      floatDuration: 6.7,
      phaseDelay: 2.4,
      exitX: -135,
      exitY: 85,
      exitRotate: -10,
      exitDelay: 0.1,
      enterFromX: -70,
      enterFromY: 18,
    },
    mobileVisible: false,
  },
  {
    id: "open-book",
    src: "/landing/objects/obj-open-book.webp",
    alt: "Open linen-bound German academic dictionary",
    desktopPos: {
      bottom: "15%",
      left: "4%",
      size: 106,
      depthLayer: "front",
      rotate: 4,
      rotateX: -4,
      rotateY: 5,
      depth: 28,
      floatX: 8,
      floatY: 16,
      floatRotate: 3.5,
      floatDuration: 9.1,
      phaseDelay: 0.9,
      exitX: -160,
      exitY: 95,
      exitRotate: 9,
      exitDelay: 0.02,
      enterFromX: -84,
      enterFromY: 36,
    },
    mobileVisible: true,
  },
  {
    id: "suitcase",
    src: "/landing/objects/obj-suitcase.webp",
    alt: "Miniature ribbed brushed-aluminum travel suitcase",
    desktopPos: {
      bottom: "6.5%",
      left: "18.5%",
      size: 80,
      depthLayer: "back",
      baseOpacity: 0.88,
      rotate: -4,
      rotateX: 3,
      rotateY: -4,
      depth: 12,
      floatX: 5,
      floatY: 9,
      floatRotate: 2.4,
      floatDuration: 9.9,
      phaseDelay: 3.2,
      exitX: -90,
      exitY: 52,
      exitRotate: -5,
      exitDelay: 0.18,
      enterFromX: -56,
      enterFromY: 28,
    },
    mobileVisible: false,
  },
];

export interface NavEntry {
  index: string;
  label: string;
  href: string;
  note: string;
  asset: LandingPhotoAsset;
}

export const NAV_ENTRIES: NavEntry[] = [
  {
    index: "01",
    label: "Home",
    href: "#arrival",
    note: "Arrival in Germany",
    asset: LANDING_PHOTOS.heroKoblenz,
  },
  {
    index: "02",
    label: "Visa tracker",
    href: "#visa-tracker",
    note: "Community queue timelines",
    asset: LANDING_PHOTOS.trackerOverview,
  },
  {
    index: "03",
    label: "German classes",
    href: "#german-classes",
    note: "A1 to B1 live study",
    asset: LANDING_PHOTOS.germanClassEditorial,
  },
  {
    index: "04",
    label: "Accommodation",
    href: "#accommodation",
    note: "Rooms & shared apartments",
    asset: LANDING_PHOTOS.freiburgStreet,
  },
  {
    index: "05",
    label: "Contact",
    href: "#contact",
    note: "Direct WhatsApp desk",
    asset: LANDING_PHOTOS.berlinEveningFooter,
  },
];

export const HERO_COPY = {
  eyebrow: "STUDY IN GERMANY BY IDRESS",
  headlineLineOne: "Your future.",
  headlineLineTwo: "Made in Germany.",
  supporting:
    "From your first German word to your first day in Germany. Everything you need to move forward, together.",
  primaryCta: {
    label: "Visa tracker",
    href: "/tracker",
  },
  secondaryCta: {
    label: "German classes",
    href: "/german-classes",
  },
};

export const MANIFESTO_COPY = {
  lines: [
    "Germany is more than a destination.",
    "It's where new ideas begin, where education opens doors, and where your ambitions become something real.",
    "We're here to make that journey a little simpler.",
  ],
};

export const TRANSFORMATION_PHRASES = [
  { en: "Every", de: "Jede" },
  { en: "journey", de: "Reise" },
  { en: "begins", de: "beginnt" },
  { en: "with", de: "mit" },
  { en: "a", de: "einem" },
  { en: "single", de: "einzigen" },
  { en: "step.", de: "Schritt." },
] as const;

export const VISA_TRACKER_COPY = {
  eyebrow: "01 / VISA TRACKER",
  headline: "Track your visa journey with clarity.",
  description:
    "Follow community-reported German student visa timelines, embassy queue movement, appointment updates and application progress across Islamabad and Karachi.",
  closingStatement: "Real timelines from real applicants.",
  journeyStages: [
    {
      id: "waiting-list",
      label: "Waiting list",
      cue: "Cohort entry",
    },
    {
      id: "document-submission",
      label: "Document submission",
      cue: "Invite & review",
    },
    {
      id: "appointment",
      label: "Appointment",
      cue: "Embassy visit",
    },
    {
      id: "visa-decision",
      label: "Visa decision",
      cue: "Final outcome",
    },
  ],
  midgroundTags: [
    { label: "Queue overview", posClass: "left-[4%] top-[18%]" },
    { label: "Applicant journeys", posClass: "right-[5%] top-[22%]" },
    { label: "Wait-time insights", posClass: "left-[6%] bottom-[22%]" },
    { label: "Personal journey", posClass: "right-[4%] bottom-[20%]" },
  ],
  capabilityFragments: [
    {
      id: "queue-overview",
      label: "Queue overview",
      detail: "Islamabad & Karachi pace",
      kind: "screen-crop" as const,
      asset: LANDING_PHOTOS.trackerOverview,
      depth: 1.15,
      posClass: "lg:left-[6%] lg:top-[14%]",
    },
    {
      id: "applicant-journeys",
      label: "Applicant journeys",
      detail: "Searchable public entries",
      kind: "screen-crop" as const,
      asset: LANDING_PHOTOS.trackerJourney,
      depth: 0.9,
      posClass: "lg:right-[7%] lg:top-[13%]",
    },
    {
      id: "wait-time-insights",
      label: "Wait-time insights",
      detail: "Observed stage intervals",
      kind: "screen-crop" as const,
      asset: LANDING_PHOTOS.trackerAnalytics,
      depth: 1.25,
      posClass: "lg:left-[4%] lg:top-[48%]",
    },
    {
      id: "submission-trends",
      label: "Submission trends",
      detail: "Weekly cohort movement",
      kind: "mini-chart" as const,
      depth: 0.85,
      posClass: "lg:right-[5%] lg:top-[47%]",
    },
    {
      id: "appointment-updates",
      label: "Appointment updates",
      detail: "Scheduled & completed dates",
      kind: "mini-calendar" as const,
      depth: 1.1,
      posClass: "lg:left-[12%] lg:bottom-[13%]",
    },
    {
      id: "personal-progress",
      label: "Personal journey progress",
      detail: "Your milestones in context",
      kind: "mini-progress" as const,
      depth: 0.95,
      posClass: "lg:right-[11%] lg:bottom-[14%]",
    },
  ],
  views: [
    {
      key: "overview",
      label: "Queue overview",
      caption: "Live community-reported embassy pace across Islamabad and Karachi",
      asset: LANDING_PHOTOS.trackerOverview,
    },
    {
      key: "journey",
      label: "Applicant journeys",
      caption: "Public approved entries searchable by Tracking ID, intake, and university",
      asset: LANDING_PHOTOS.trackerJourney,
    },
    {
      key: "analytics",
      label: "Wait-time insights",
      caption: "Historical stage durations from community records (unofficial planning data)",
      asset: LANDING_PHOTOS.trackerAnalytics,
    },
  ],
  cta: {
    label: "Explore Visa Tracker",
    href: "/tracker",
  },
  disclaimer:
    "Community-submitted applicant timelines for planning guidance only — independent and unofficial.",
};

export const GERMAN_CLASSES_COPY = {
  eyebrow: "02 / GERMAN LANGUAGE CLASSES",
  headline: "Learn German. Live Germany.",
  description:
    "Join live German language classes, learn from experienced teachers and develop the confidence to communicate in everyday life.",
  levels: [
    {
      code: "A1",
      title: "Foundations",
      summary: "Everyday introductions, clear pronunciation, and core sentence rhythm.",
    },
    {
      code: "A2",
      title: "Daily fluency",
      summary: "Housing, rail travel, campus registration, and confident small talk.",
    },
    {
      code: "B1",
      title: "Independent speaking",
      summary: "Structured discussions, embassy interviews, and life in Germany.",
    },
  ],
  cta: {
    label: "Explore German classes",
    href: "/german-classes",
  },
  secondaryCta: {
    label: "Meet our teachers",
    href: "/german-classes#stories",
  },
};

export const ACCOMMODATION_COPY = {
  eyebrow: "03 / STUDENT ACCOMMODATION",
  headline: "Find your place in Germany.",
  description:
    "Discover student rooms, shared apartments and accommodation across Germany. Whether you're looking for your next home or have a room to offer, connect with the student community.",
  primaryCta: { label: "Find accommodation", href: "/accommodation" },
  secondaryCta: { label: "List your accommodation", href: "/accommodation/new" },
  listHeading: "Available now",
  exploreAll: { label: "Explore all listings", href: "/accommodation" },
};

export const GERMAN_CLASSES_PAGE_COPY = {
  eyebrow: "DEUTSCH MIT IDRESS",
  headline: "Learn German. Live Germany.",
  intro:
    "Live, instructor-led German courses designed to prepare you for university, everyday conversations, and life in Germany.",
  methodologyHeading: "How live cohorts work",
  methodology: [
    {
      index: "01",
      title: "Spoken comprehension from day one",
      body: "Live sessions center on hearing, responding, and forming real sentences together rather than passive slide reading.",
    },
    {
      index: "02",
      title: "Grammar anchored in daily situations",
      body: "Sentence structure is introduced directly alongside housing, university administration, and travel vocabulary you will actually use.",
    },
    {
      index: "03",
      title: "Transparent batch scheduling",
      body: "Upcoming A1, A2, and B1 intake dates and seat availability are shared directly via WhatsApp and the Learn German broadcast channel.",
    },
  ],
  levels: [
    {
      level: "A1",
      name: "Build your foundation",
      focus:
        "Everyday vocabulary, basic conversations, pronunciation and essential sentence structures.",
    },
    {
      level: "A2",
      name: "Communicate independently",
      focus:
        "Handle common situations, understand everyday German and express yourself with more confidence.",
    },
    {
      level: "B1",
      name: "Prepare for real-world German",
      focus:
        "Conversational independence, structured communication and preparation for academic and everyday life.",
    },
  ],
  channels: WHATSAPP_CHANNELS,
  communities: WHATSAPP_COMMUNITIES,
  whatsappDirectUrl: `https://wa.me/${whatsappSupport.phone}?text=${encodeURIComponent(
    "Hi Idress, I would like details about upcoming German language course batches."
  )}`,
  directPhone: whatsappSupport.displayPhone,
};

export const COMING_SOON_COPY = {
  eyebrow: "05 / WHAT'S NEXT",
  headline: "Germany is only the beginning.",
  supporting:
    "We're building more ways to help students learn, prepare and move forward.",
  items: [
    {
      index: "01",
      title: "Guided university discovery",
      note: "Deeper programme matching alongside the public university directory.",
      photo: LANDING_PHOTOS.bonnUniversity,
      status: "Coming soon",
    },
    {
      index: "02",
      title: "Application organization",
      note: "Calmer document checklists and deadline rhythm across intakes.",
      photo: LANDING_PHOTOS.cologneLibrary,
      status: "Coming soon",
    },
    {
      index: "03",
      title: "Student city communities",
      note: "Connecting incoming students by German city before semester start.",
      photo: LANDING_PHOTOS.studentLifeCampus,
      status: "Coming soon",
    },
    {
      index: "04",
      title: "Personalized preparation",
      note: "Tailored milestone timelines combining language level and intake.",
      photo: LANDING_PHOTOS.futureEcosystem,
      status: "Coming soon",
    },
  ],
  cta: {
    label: "Stay informed",
    href: WHATSAPP_CHANNELS[0].href,
  },
  supportHref: whatsappSupportUrl,
  supportLabel: `WhatsApp ${whatsappSupport.displayPhone}`,
};

export const FOOTER_COPY = {
  statement: "See you in Germany.",
  germanStatement: "Bis bald.",
  cta: {
    label: "Start your journey",
    href: "/tracker",
  },
  navigationLinks: [
    { label: "Live visa tracker", href: "/tracker" },
    { label: "German classes", href: "/german-classes" },
    { label: "Universities", href: "/universities" },
    { label: "Accommodation", href: "/accommodation" },
    { label: "Timeline calculator", href: "/calculator" },
    { label: "Grade calculator", href: COMMUNITY_LINKS.gradeCalculator, external: true },
  ],
  communityLinks: [
    { label: "Updates channel", href: WHATSAPP_CHANNELS[0].href, external: true },
    { label: "Learn German channel", href: WHATSAPP_CHANNELS[1].href, external: true },
    { label: `WhatsApp ${whatsappSupport.displayPhone}`, href: whatsappSupportUrl, external: true },
  ],
  legalLinks: [
    { label: "About & disclaimer", href: "/about" },
    { label: "Privacy notice", href: "/about#privacy" },
  ],
  copyright: `© ${new Date().getFullYear()} Study in Germany by Idress. Independent student platform.`,
};
