import Link from "next/link";
import type { ReactNode } from "react";
import Icon from "@/components/ui/Icon";
import { LogoMark } from "@/components/Logo";

/** Shared card for error / not-found screens. Mirrors the existing auth-flow cards (unsubscribe, login). */
export default function ErrorScreen({
  title,
  message,
  reference,
  actions,
}: {
  title: string;
  message: string;
  reference?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex min-h-[70dvh] items-center justify-center bg-paper px-4 py-12">
      <div role="alert" className="w-full max-w-md rounded-2xl border border-line bg-paper-raised p-6 text-center sm:p-8">
        <div className="mx-auto mb-4 flex w-fit items-center gap-2">
          <LogoMark size={32} />
          <span className="text-sm font-bold text-ink-900">Visa Tracker</span>
        </div>
        <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full bg-red-50 text-red-600 dark:bg-red-950/40">
          <Icon name="alert" size={22} />
        </div>
        <h1 className="text-lg font-bold text-ink-900">{title}</h1>
        <p className="mt-1.5 text-[13px] text-ink-600">{message}</p>
        {reference ? <p className="mt-2 text-[11px] text-mute">Reference: {reference}</p> : null}
        <div className="flex flex-wrap justify-center gap-2 pt-4">
          {actions ?? (
            <Link href="/overview" className="btn-secondary !min-h-[40px]">
              Back to overview
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
