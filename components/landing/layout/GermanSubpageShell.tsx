"use client";

import type { ReactNode } from "react";
import ContinuousCanvas from "./ContinuousCanvas";
import LandingNavbar from "./LandingNavbar";
import SmoothScrollProvider from "./SmoothScrollProvider";
import FooterExperience from "../sections/FooterExperience";

/** Shared chrome for German-classes subpages (teacher profile, review flow): same navbar, canvas, footer and grid. */
export default function GermanSubpageShell({ children }: { children: ReactNode }) {
  return (
    <SmoothScrollProvider>
      <ContinuousCanvas>
        <div className="sig-page-enter relative w-full">
          <LandingNavbar activeHref="#german-classes" mode="subpage" />
          <main className="pb-24 pt-[84px] md:pb-32 md:pt-[96px]">
            <div className="sig-container">{children}</div>
          </main>
          <FooterExperience />
        </div>
      </ContinuousCanvas>
    </SmoothScrollProvider>
  );
}
