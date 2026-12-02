"use client";

import { useState } from "react";
import Link from "next/link";
import AuthLayout from "@/components/AuthLayout";
import Field from "@/components/ui/Field";
import Button from "@/components/ui/Button";
import { Notice } from "@/components/ui/States";
import { apiFetch, jsonInit } from "@/lib/api";

export default function AdminForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await apiFetch("/api/admin/password/forgot", jsonInit("POST", { email: email.trim() }));
      setSent(true);
    } catch (err: any) {
      setError(err?.message || "Could not send the reset link.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your administrator email and we will send you a link to choose a new password."
      points={[
        { icon: "shield", text: "Reset links work once and expire in 30 minutes" },
        { icon: "lock", text: "Resetting signs out every other session" },
      ]}
      footer={
        <Link href="/admin/login" className="font-semibold text-ink-900 hover:underline">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <Notice tone="success">
          If an administrator account exists for that email, a reset link is on its way. Check your inbox.
        </Notice>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Email" htmlFor="email">
            <input
              id="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              className="input !min-h-[44px]"
              placeholder="admin@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </Field>
          {error && <Notice tone="error">{error}</Notice>}
          <Button type="submit" variant="primary" size="lg" fullWidth loading={loading} disabled={!email.trim()}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
