"use client";

import { useEffect, useState } from "react";
import { LogoMark } from "@/components/Logo";
import Button from "@/components/ui/Button";

export default function PreferencesPage({ params }: { params: { token: string } }) {
  const [status, setStatus] = useState<"loading" | "SUBSCRIBED" | "UNSUBSCRIBED" | "PENDING" | "error">("loading");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const url = `/api/email/public/preferences/${encodeURIComponent(params.token)}`;

  useEffect(() => {
    fetch(url, { cache: "no-store" })
      .then(async (r) => { const d = await r.json().catch(() => null); if (!r.ok) return setStatus("error"); setEmail(d.email); setStatus(d.status); })
      .catch(() => setStatus("error"));
  }, [url]);

  async function change(action: "unsubscribe" | "resubscribe") {
    setBusy(true);
    setError("");
    try {
      const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
      const d = await r.json().catch(() => null);
      if (!r.ok) setError(d?.error || "Could not update your preference.");
      else setStatus(d.status);
    } catch { setError("Could not reach the server."); } finally { setBusy(false); }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-line bg-paper-raised p-6 sm:p-8">
        <div className="mx-auto mb-4 flex w-fit items-center gap-2"><LogoMark size={32} /><span className="text-sm font-bold text-ink-900">Visa Tracker</span></div>
        {status === "loading" && <p className="text-center text-sm text-ink-600">One moment…</p>}
        {status === "error" && <p className="text-center text-sm text-ink-600">This link is not valid. Use the link in your most recent email.</p>}
        {(status === "SUBSCRIBED" || status === "UNSUBSCRIBED" || status === "PENDING") && (
          <div className="space-y-3">
            <h1 className="text-center text-lg font-semibold">Email preferences</h1>
            <p className="text-center text-sm text-ink-600">{email}</p>
            <div className="rounded-lg border border-line p-3 text-sm">
              <p className="font-medium">Study updates and announcements</p>
              <p className="mt-0.5 text-xs text-mute">{status === "SUBSCRIBED" ? "You are subscribed." : "You are not subscribed."} Account and security emails (like sign-in codes) are separate and always sent.</p>
            </div>
            {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
            {status === "SUBSCRIBED" ? <Button variant="secondary" fullWidth loading={busy} onClick={() => change("unsubscribe")}>Unsubscribe</Button> : <Button fullWidth loading={busy} onClick={() => change("resubscribe")}>Subscribe again</Button>}
          </div>
        )}
      </div>
    </div>
  );
}
