"use client";

import { useMemo, useState } from "react";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import { useSetHeaderActions } from "@/components/PageTitle";
import { TrackerDesktopFilterTrigger, TrackerMobileFilterTrigger } from "@/components/tracker/TrackerFilterTrigger";

/**
 * Mounts the same "Filters" button the tracker uses into the top bar and opens a right-edge drawer
 * (bottom sheet on phones). Edits are drafted and only applied with "Apply filters".
 */
export default function HeaderFilters<T extends Record<string, any>>({ value, empty, activeCount, onApply, children }: {
  value: T;
  empty: T;
  activeCount: number;
  onApply: (next: T) => void;
  children: (draft: T, set: (patch: Partial<T>) => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<T>(value);

  const actions = useMemo(
    () => ({
      desktop: <TrackerDesktopFilterTrigger activeCount={activeCount} open={open} onClick={() => { setDraft(value); setOpen(true); }} controlsId="email-filter-drawer" />,
      mobile: <TrackerMobileFilterTrigger activeCount={activeCount} open={open} onClick={() => { setDraft(value); setOpen(true); }} />,
    }),
    [activeCount, open, value]
  );
  useSetHeaderActions(actions);

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title="Filters"
      variant="drawer"
      footer={
        <>
          <Button variant="ghost" onClick={() => { setDraft(empty); onApply(empty); setOpen(false); }}>Clear all</Button>
          <Button onClick={() => { onApply(draft); setOpen(false); }}>Apply filters</Button>
        </>
      }
    >
      <div id="email-filter-drawer" className="space-y-5">{children(draft, (p) => setDraft((d) => ({ ...d, ...p })))}</div>
    </Modal>
  );
}

/** Radio-style option list used inside the drawer. */
export function FilterGroup({ label, value, options, onChange }: { label: string; value: string; options: { v: string; l: string }[]; onChange: (v: string) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-mute">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button key={o.v} type="button" aria-pressed={value === o.v} onClick={() => onChange(o.v)} className={`rounded-lg border px-2.5 py-1.5 text-[13px] font-medium ${value === o.v ? "border-neutral-900 bg-neutral-900 text-white dark:border-[#FAFAFA] dark:bg-[#FAFAFA] dark:text-[#0A0A0A]" : "border-line-strong hover:bg-[rgb(var(--hover))]"}`}>{o.l}</button>
        ))}
      </div>
    </fieldset>
  );
}
