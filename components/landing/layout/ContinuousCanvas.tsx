"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { CANVAS_COLORS } from "../config/animation-config";

interface ContinuousCanvasContextValue {
  /** 0 = pure light (#F6F5F3), 1 = pure dark (#181818) */
  setThemeProgress: (progress: number) => void;
  isDarkSurface: boolean;
}

const ContinuousCanvasContext = createContext<ContinuousCanvasContextValue>({
  setThemeProgress: () => {},
  isDarkSurface: false,
});

export function useContinuousCanvas() {
  return useContext(ContinuousCanvasContext);
}

function lerpChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

function lerpRgb(
  from: readonly [number, number, number],
  to: readonly [number, number, number],
  t: number
): string {
  return `rgb(${lerpChannel(from[0], to[0], t)}, ${lerpChannel(from[1], to[1], t)}, ${lerpChannel(from[2], to[2], t)})`;
}

export default function ContinuousCanvas({
  children,
  initialDark = false,
}: {
  children: ReactNode;
  initialDark?: boolean;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const darkRef = useRef(initialDark);
  const [isDarkSurface, setIsDarkSurface] = useState(initialDark);

  const applyThemeProgress = useCallback((rawProgress: number) => {
    const t = Math.max(0, Math.min(1, rawProgress));
    const el = rootRef.current;
    if (!el) return;

    const bg = lerpRgb(CANVAS_COLORS.lightBgRgb, CANVAS_COLORS.darkBgRgb, t);
    const fg = lerpRgb(CANVAS_COLORS.lightTextRgb, CANVAS_COLORS.darkTextRgb, t);
    const muted = lerpRgb(CANVAS_COLORS.lightMutedRgb, CANVAS_COLORS.darkMutedRgb, t);
    const hairlineAlpha = (0.12 + t * 0.04).toFixed(3);
    const hairlineChannel = lerpChannel(21, 246, t);
    const hairline = `rgba(${hairlineChannel}, ${hairlineChannel}, ${hairlineChannel}, ${hairlineAlpha})`;

    el.style.setProperty("--canvas-bg", bg);
    el.style.setProperty("--canvas-fg", fg);
    el.style.setProperty("--canvas-muted", muted);
    el.style.setProperty("--canvas-hairline", hairline);

    const nextDark = t >= 0.48;
    if (nextDark !== darkRef.current) {
      darkRef.current = nextDark;
      setIsDarkSurface(nextDark);
    }
  }, []);

  useEffect(() => {
    applyThemeProgress(initialDark ? 1 : 0);
  }, [initialDark, applyThemeProgress]);

  const value = useMemo(
    () => ({
      setThemeProgress: applyThemeProgress,
      isDarkSurface,
    }),
    [applyThemeProgress, isDarkSurface]
  );

  return (
    <ContinuousCanvasContext.Provider value={value}>
      <div
        ref={rootRef}
        className="sig-landing"
        style={{
          backgroundColor: "var(--canvas-bg, #F6F5F3)",
          color: "var(--canvas-fg, #151515)",
        }}
      >
        {children}
      </div>
    </ContinuousCanvasContext.Provider>
  );
}
