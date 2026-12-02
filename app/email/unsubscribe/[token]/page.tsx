"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LogoMark } from "@/components/Logo";
import Button from "@/components/ui/Button";

type State = "loading" | "ready" | "done" | "already" | "error";

/**
 * Landing page for the unsubscribe link in emails. Opening the page changes nothing (link scanners and previews
 * load it); the person confirms with a button, which sends a POST. One-click unsubscribe from the mail client uses the API directly.
 */
export default function UnsubscribePage({ params }: { params: { token: string } }) {
  const [state, setState] = useState<State>("loading");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`/api/email/public/unsubscribe/${encodeURIComponent(params.token)}`, { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json().catch(() => null);
        if (!r.ok) return setState("error");
        setEmail(d?.email || "");
        setState(d?.status === "UNSUBSCRIBED" ? "already" : "ready");
      })
      .catch(() => setState("error"));
  }, [params.token]);

  async function confirm() {
    setBusy(true);
    try {
      const r = await fetch(`/api/email/public/unsubscribe/${encodeURIComponent(params.token)}`, { method: "POST" });
      setState(r.ok ? "done" : "error");
    } catch { setState("error"); } finally { setBusy(false); }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-line bg-paper-raised p-6 text-center sm:p-8">
        <div className="mx-auto mb-4 flex w-fit items-center gap-2"><LogoMark size={32} /><span className="text-sm font-bold text-ink-900">Visa Tracker</span></div>
        {state === "loading" && <p className="text-sm text-ink-600">One moment…</p>}
        {state === "ready" && (
          <div className="space-y-3">
            <h1 className="text-lg font-semibold">Unsubscribe from emails?</h1>
            <p className="text-sm text-ink-600">{email ? `${email} will` : "You will"} stop receiving our study updates and announcements. Account and security messages are not affected.</p>
            <Button onClick={confirm} loading={busy} fullWidth>Unsubscribe</Button>
            <Link href={`/email/preferences/${encodeURIComponent(params.token)}`} className="block text-xs text-mute underline">Manage preferences instead</Link>
          </div>
        )}
        {(state === "done" || state === "already") && (
          <div className="space-y-2">
            <h1 className="text-lg font-semibold">{state === "done" ? "You are unsubscribed" : "You are already unsubscribed"}</h1>
            <p className="text-sm text-ink-600">You will not receive further marketing emails from us.</p>
            <Link href={`/email/preferences/${encodeURIComponent(params.token)}`} className="block pt-1 text-xs text-mute underline">Changed your mind? Manage preferences</Link>
          </div>
        )}
        {state === "error" && (
          <div className="space-y-2"><h1 className="text-lg font-semibold">This link is not valid</h1><p className="text-sm text-ink-600">It may have been copied incorrectly. Use the unsubscribe link in the most recent email.</p></div>
        )}
      </div>
    </div>
  );
}
