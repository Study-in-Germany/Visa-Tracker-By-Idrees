"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { EmailDoc } from "@/lib/broadcast/blocks";

export const STATUS_META: Record<string, { label: string; cls: string }> = {
  DRAFT: { label: "Draft", cls: "bg-paper-sunk text-ink-700" },
  SCHEDULED: { label: "Scheduled", cls: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300" },
  QUEUED: { label: "Queued", cls: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300" },
  SENDING: { label: "Sending", cls: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" },
  PAUSED: { label: "Paused", cls: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" },
  COMPLETED: { label: "Completed", cls: "bg-green-100 text-green-800 dark:bg-green-500/15 dark:text-green-300" },
  PARTIALLY_FAILED: { label: "Partially failed", cls: "bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300" },
  FAILED: { label: "Failed", cls: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300" },
  CANCELLED: { label: "Cancelled", cls: "bg-paper-sunk text-mute" },
};

export function StatusPill({ status }: { status: string }) {
  const m = STATUS_META[status] ?? { label: status, cls: "bg-paper-sunk text-ink-700" };
  return <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${m.cls}`}>{m.label}</span>;
}

export function Progress({ value, tone = "bg-ink-800" }: { value: number; tone?: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div className="flex items-center gap-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-paper-sunk"><div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} /></div>
      <span className="text-[11px] tabular-nums text-mute">{pct}%</span>
    </div>
  );
}

export function fmtDateTime(v: string | Date | null | undefined, tz?: string): string {
  if (!v) return "–";
  try {
    return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: tz }).format(new Date(v));
  } catch {
    return "–";
  }
}

export const fmtBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(2)} MB`);

/** Converts a wall-clock time in an IANA zone to a UTC instant (DST-safe via Intl offset probing). */
export function zonedToUtc(local: string, timeZone: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const offsetAt = (t: number) => {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(t));
    const g = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second")) - t;
  };
  let t = guess - offsetAt(guess);
  t = guess - offsetAt(t);
  return new Date(t);
}

/** Undo/redo history for the email document. Edits to the same field within 600 ms collapse into one step. */
export function useDocHistory(initial: EmailDoc | null) {
  const [doc, setDocState] = useState<EmailDoc | null>(initial);
  const past = useRef<EmailDoc[]>([]);
  const future = useRef<EmailDoc[]>([]);
  const lastPush = useRef(0);
  const [, force] = useState(0);

  const set = useCallback((next: EmailDoc | ((d: EmailDoc) => EmailDoc), opts?: { coalesce?: boolean }) => {
    setDocState((cur) => {
      if (!cur) return cur;
      const value = typeof next === "function" ? next(cur) : next;
      const now = Date.now();
      if (!(opts?.coalesce && now - lastPush.current < 600)) {
        past.current.push(cur);
        if (past.current.length > 100) past.current.shift();
      }
      lastPush.current = now;
      future.current = [];
      return value;
    });
    force((n) => n + 1);
  }, []);

  const reset = useCallback((d: EmailDoc) => {
    past.current = [];
    future.current = [];
    setDocState(d);
    force((n) => n + 1);
  }, []);

  const undo = useCallback(() => {
    setDocState((cur) => {
      const prev = past.current.pop();
      if (!prev || !cur) return cur;
      future.current.push(cur);
      return prev;
    });
    force((n) => n + 1);
  }, []);

  const redo = useCallback(() => {
    setDocState((cur) => {
      const nxt = future.current.pop();
      if (!nxt || !cur) return cur;
      past.current.push(cur);
      return nxt;
    });
    force((n) => n + 1);
  }, []);

  return { doc, set, reset, undo, redo, canUndo: past.current.length > 0, canRedo: future.current.length > 0 };
}

export function useDebouncedEffect(fn: () => void, deps: unknown[], ms: number) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const t = setTimeout(() => ref.current(), ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/** Miniature drawing of a template's real layout (rows follow the template's block structure). */
export function TemplateThumb({ rows }: { rows: string[] }) {
  const bar = "rounded-[2px] bg-slate-300 dark:bg-neutral-600";
  return (
    <div className="flex h-[76px] w-full flex-col gap-[3px] overflow-hidden rounded border border-line bg-white p-1.5 dark:bg-neutral-900" aria-hidden="true">
      {rows.slice(0, 7).map((r, i) => {
        switch (r) {
          case "logo": return <div key={i} className={`h-1 w-1/3 ${bar}`} />;
          case "hero": return <div key={i} className="h-[16px] w-full rounded-[2px] bg-emerald-200/80 dark:bg-emerald-900/50" />;
          case "title": return <div key={i} className="h-[5px] w-3/4 rounded-[2px] bg-slate-700 dark:bg-neutral-300" />;
          case "lines": return <div key={i} className="space-y-[2px]"><div className={`h-[2px] w-full ${bar}`} /><div className={`h-[2px] w-5/6 ${bar}`} /></div>;
          case "button": return <div key={i} className="h-[6px] w-1/3 rounded-[2px] bg-emerald-800" />;
          case "cols": return <div key={i} className="flex gap-1"><div className={`h-[8px] flex-1 ${bar}`} /><div className={`h-[8px] flex-1 ${bar}`} /></div>;
          case "card": return <div key={i} className="flex gap-1 rounded-[2px] bg-slate-100 p-[2px] dark:bg-neutral-800"><div className="h-[12px] w-[9px] bg-emerald-200 dark:bg-emerald-900/50" /><div className="flex-1 space-y-[2px] pt-[1px]"><div className={`h-[2px] w-full ${bar}`} /><div className={`h-[2px] w-2/3 ${bar}`} /></div></div>;
          case "list": return <div key={i} className="space-y-[2px]">{[0, 1].map((k) => <div key={k} className="flex items-center gap-[2px]"><div className="h-[2px] w-[2px] rounded-full bg-slate-500" /><div className={`h-[2px] w-2/3 ${bar}`} /></div>)}</div>;
          case "stat": return <div key={i} className="h-[8px] w-full rounded-[2px] bg-emerald-100 dark:bg-emerald-900/30" />;
          case "sign": return <div key={i} className="h-[3px] w-1/4 rounded-[2px] bg-slate-500" />;
          default: return null;
        }
      })}
    </div>
  );
}
