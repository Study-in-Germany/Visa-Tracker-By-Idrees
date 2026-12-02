"use client";

import { useEffect } from "react";
import Link from "next/link";
import ErrorScreen from "@/components/ui/ErrorScreen";

// Route-level error boundary. Never renders error.message (it can contain internal detail in dev and is redacted in prod);
// `digest` is the server-log correlation id Next.js attaches to server-side errors.
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Keep a client-side breadcrumb without exposing the message to the page.
    console.error("[route-error]", error.digest ?? "no-digest");
  }, [error]);

  return (
    <ErrorScreen
      title="Something went wrong"
      message="We couldn't load this page. Please try again, and if it keeps happening come back in a few minutes."
      reference={error.digest}
      actions={
        <>
          <button type="button" onClick={reset} className="btn-primary !min-h-[40px]">
            Try again
          </button>
          <Link href="/overview" className="btn-secondary !min-h-[40px]">
            Back to overview
          </Link>
        </>
      }
    />
  );
}
