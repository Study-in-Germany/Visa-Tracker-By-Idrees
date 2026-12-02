"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export function Spinner({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" className="animate-spin motion-reduce:animate-none">
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** Idle and pending faces share one grid cell, so the button keeps the width of the longer one and never shifts. */
export function PendingLabel({ pending, pendingLabel, icon, children }: { pending: boolean; pendingLabel: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-grid items-center justify-items-center [&>*]:col-start-1 [&>*]:row-start-1">
      <span className={`inline-flex items-center gap-2 ${pending ? "invisible" : ""}`}>
        {children}
        {icon}
      </span>
      <span className={`inline-flex items-center gap-2 ${pending ? "" : "invisible"}`} aria-hidden={!pending}>
        <Spinner />
        {pendingLabel}
      </span>
    </span>
  );
}

const plainClick = (e: React.MouseEvent) =>
  e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && !e.defaultPrevented;

/**
 * Link that shows real navigation progress. Soft navigations run inside a transition, so `pending` lasts exactly until
 * the route has rendered; `hard` links (full page loads) are pending from the click until the browser leaves the page.
 */
export function NavLink({
  href,
  pendingLabel = "Opening…",
  icon,
  hard,
  className = "",
  children,
}: {
  href: string;
  pendingLabel?: string;
  icon?: ReactNode;
  hard?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [transitioning, startTransition] = useTransition();
  const [leaving, setLeaving] = useState(false);
  const pending = transitioning || leaving;

  useEffect(() => {
    const reset = () => setLeaving(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  const onClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (pending) return e.preventDefault();
    if (!plainClick(e)) return;
    if (hard) return setLeaving(true);
    e.preventDefault();
    startTransition(() => router.push(href));
  };

  const content = (
    <PendingLabel pending={pending} pendingLabel={pendingLabel} icon={icon}>
      {children}
    </PendingLabel>
  );
  return hard ? (
    <a href={href} onClick={onClick} aria-busy={pending} className={className}>
      {content}
    </a>
  ) : (
    <Link href={href} onClick={onClick} aria-busy={pending} className={className}>
      {content}
    </Link>
  );
}
