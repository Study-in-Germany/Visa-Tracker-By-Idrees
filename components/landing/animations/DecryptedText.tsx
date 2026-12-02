"use client";

import { forwardRef, useImperativeHandle, useRef } from "react";
import { TRANSFORMATION_PHRASES } from "../config/landing-content";

export interface DecryptedTextHandle {
  setProgress: (progress: number) => void;
}

interface DecryptedTextProps {
  className?: string;
}

const GLYPH_POOL = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyzäöüß0123456789";

function pickDeterministicGlyph(phraseIdx: number, charIdx: number, bucket: number): string {
  const hash = (phraseIdx * 31 + charIdx * 17 + bucket * 13) % GLYPH_POOL.length;
  return GLYPH_POOL.charAt(Math.abs(hash));
}

export function interpolatePhrase(
  en: string,
  de: string,
  localProgress: number,
  phraseIdx: number
): { text: string; isScrambling: boolean } {
  const t = Math.max(0, Math.min(1, localProgress));
  if (t <= 0.01) return { text: en, isScrambling: false };
  if (t >= 0.99) return { text: de, isScrambling: false };

  const stepBucket = Math.floor(t * 16);
  const targetLength = Math.round(en.length + (de.length - en.length) * t);
  const chars: string[] = [];

  for (let i = 0; i < targetLength; i++) {
    const charThreshold = (i + 0.5) / Math.max(1, targetLength);
    // Early phase: still English; Middle: mechanical rolling; Late: locks into German
    if (t < 0.34) {
      const enChar = en[i];
      if (enChar && (t < 0.14 || i / Math.max(1, en.length) > t * 2.5)) {
        chars.push(enChar);
      } else {
        chars.push(pickDeterministicGlyph(phraseIdx, i, stepBucket));
      }
    } else if (t < 0.64) {
      chars.push(pickDeterministicGlyph(phraseIdx, i, stepBucket));
    } else {
      const lockProgress = (t - 0.64) / 0.36;
      if (lockProgress >= charThreshold) {
        chars.push(de[i] ?? "");
      } else {
        chars.push(pickDeterministicGlyph(phraseIdx, i, stepBucket));
      }
    }
  }

  return { text: chars.join(""), isScrambling: true };
}

const DecryptedText = forwardRef<DecryptedTextHandle, DecryptedTextProps>(
  function DecryptedText({ className = "" }, ref) {
    const phraseRefs = useRef<(HTMLSpanElement | null)[]>([]);
    const lastProgressRef = useRef(-1);

    useImperativeHandle(ref, () => ({
      setProgress(rawProgress: number) {
        const p = Math.max(0, Math.min(1, rawProgress));
        if (Math.abs(p - lastProgressRef.current) < 0.002) return;
        lastProgressRef.current = p;

        const count = TRANSFORMATION_PHRASES.length;
        const windowSize = 0.42;
        const staggerSpan = 1 - windowSize;

        TRANSFORMATION_PHRASES.forEach((phrase, idx) => {
          const el = phraseRefs.current[idx];
          if (!el) return;

          const start = (idx / Math.max(1, count - 1)) * staggerSpan;
          const local = (p - start) / windowSize;
          const { text, isScrambling } = interpolatePhrase(phrase.en, phrase.de, local, idx);

          if (el.textContent !== text) {
            el.textContent = text;
          }
          el.style.opacity = isScrambling ? "0.78" : "1";
        });
      },
    }));

    return (
      <span className={className}>
        <span className="sr-only">
          Every journey begins with a single step. Jede Reise beginnt mit einem einzigen Schritt.
        </span>
        <span aria-hidden="true">
          {TRANSFORMATION_PHRASES.map((phrase, idx) => (
            <span
              key={phrase.en}
              ref={(el) => {
                phraseRefs.current[idx] = el;
              }}
              className="inline-block transition-opacity duration-75"
              style={{
                marginRight: idx < TRANSFORMATION_PHRASES.length - 1 ? "0.28em" : undefined,
              }}
            >
              {phrase.en}
            </span>
          ))}
        </span>
      </span>
    );
  }
);

export default DecryptedText;
