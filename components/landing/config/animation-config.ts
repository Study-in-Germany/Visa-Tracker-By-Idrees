export const CANVAS_COLORS = {
  lightBg: "#F6F5F3",
  lightBgRgb: [246, 245, 243] as const,
  lightText: "#151515",
  lightTextRgb: [21, 21, 21] as const,
  lightMuted: "#686866",
  lightMutedRgb: [104, 104, 102] as const,
  lightHairline: "rgba(21, 21, 21, 0.12)",

  darkBg: "#181818",
  darkBgRgb: [24, 24, 24] as const,
  darkText: "#F6F5F3",
  darkTextRgb: [246, 245, 243] as const,
  darkMuted: "#A5A5A5",
  darkMutedRgb: [165, 165, 165] as const,
  darkHairline: "rgba(246, 245, 243, 0.14)",

  accent: "#C83228",
  accentHover: "#A92820",
} as const;

export const ANIMATION_TIMINGS = {
  easeEditorial: "power3.out",
  easeSubtle: "power2.out",
  lenisDuration: 1.15,
  magneticSpring: { stiffness: 280, damping: 24, mass: 0.5 },
} as const;
