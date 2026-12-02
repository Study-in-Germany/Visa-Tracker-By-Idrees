"use client";

// Last-resort boundary: replaces the root layout, so it must be self-contained (no app CSS / providers).
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          padding: 16,
          fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
          background: "#ffffff",
          color: "#0f172a",
        }}
      >
        <div role="alert" style={{ maxWidth: 420, textAlign: "center", border: "1px solid #e2e8f0", borderRadius: 16, padding: 32 }}>
          <h1 style={{ fontSize: 18, margin: "0 0 8px" }}>Something went wrong</h1>
          <p style={{ fontSize: 13, color: "#475569", margin: "0 0 16px" }}>
            Visa Tracker hit an unexpected problem. Please try again.
          </p>
          {error.digest ? <p style={{ fontSize: 11, color: "#64748b" }}>Reference: {error.digest}</p> : null}
          <button
            type="button"
            onClick={reset}
            style={{ background: "#0f172a", color: "#fff", border: 0, borderRadius: 8, padding: "10px 16px", fontSize: 13, cursor: "pointer" }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
