import { LANDING_PHOTOS, type LandingPhotoAsset } from "./landing-content";

export interface EcosystemProduct {
  index: string;
  id: string;
  name: string;
  tag: string;
  description: string;
  ctaLabel: string;
  ctaHref: string;
  isUpcoming?: boolean;
  asset: LandingPhotoAsset;
}

export const ECOSYSTEM_HEADER = {
  eyebrow: "THE ECOSYSTEM",
  title: "Everything for your journey.",
  subtitle: "Different tools. One destination.",
};

export const ECOSYSTEM_PRODUCTS: EcosystemProduct[] = [
  {
    index: "01",
    id: "visa-tracker",
    name: "Visa Tracker",
    tag: "Live community queue",
    description:
      "Follow your application journey from waiting list registration to decision and explore real embassy appointment trends across Islamabad and Karachi.",
    ctaLabel: "Explore Visa Tracker",
    ctaHref: "/tracker",
    asset: LANDING_PHOTOS.trackerOverview,
  },
  {
    index: "02",
    id: "german-classes",
    name: "German Language Classes",
    tag: "A1 to B1 live cohorts",
    description:
      "Build confidence through structured online language learning and real conversation before you arrive on campus.",
    ctaLabel: "Explore classes",
    ctaHref: "/german-classes",
    asset: LANDING_PHOTOS.germanClassEditorial,
  },
  {
    index: "03",
    id: "student-accommodation",
    name: "Student Accommodation",
    tag: "Rooms & shared apartments",
    description:
      "Find your next home in Germany. Explore student accommodation, shared apartments and available rooms, or publish your own listing for the student community.",
    ctaLabel: "Explore accommodation",
    ctaHref: "/accommodation",
    asset: LANDING_PHOTOS.freiburgStreet,
  },
  {
    index: "04",
    id: "study-in-germany",
    name: "Study in Germany",
    tag: "Universities & programmes",
    description:
      "Explore public German universities, compare taught programmes, and convert your grades cleanly for your target semester.",
    ctaLabel: "Browse universities",
    ctaHref: "/universities",
    asset: LANDING_PHOTOS.studentLifeCampus,
  },
  {
    index: "05",
    id: "whats-next",
    name: "What's Next",
    tag: "Upcoming roadmap",
    description:
      "New tools for application organization, city student communities, and personalized preparation are actively taking shape.",
    ctaLabel: "See what's coming",
    ctaHref: "#coming-soon",
    isUpcoming: true,
    asset: LANDING_PHOTOS.futureEcosystem,
  },
];
