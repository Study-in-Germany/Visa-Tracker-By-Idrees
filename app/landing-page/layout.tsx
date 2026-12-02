import type { Metadata } from "next";
import { Chakra_Petch, Plus_Jakarta_Sans } from "next/font/google";
import "./styles/landing.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-landing-sans",
  display: "swap",
});

const chakraPetch = Chakra_Petch({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-landing-square",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Study in Germany by Idress",
  description:
    "From your first German word to your first day in Germany. Live German language cohorts, university guidance, and community student visa queue tracking.",
  openGraph: {
    title: "Study in Germany by Idress",
    description:
      "Learn German, shortlist public German universities, and inspect real community student visa timelines.",
    type: "website",
  },
};

export default function LandingPageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className={`${plusJakartaSans.variable} ${chakraPetch.variable}`}>
      {children}
    </div>
  );
}
