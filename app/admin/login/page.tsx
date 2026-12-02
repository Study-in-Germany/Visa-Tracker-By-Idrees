"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AuthLayout from "@/components/AuthLayout";
import PasswordInput from "@/components/PasswordInput";
import Field from "@/components/ui/Field";
import Button from "@/components/ui/Button";
import { Notice } from "@/components/ui/States";
import { apiFetch, jsonInit } from "@/lib/api";
import { invalidateApi } from "@/hooks/useApi";
import { broadcastAuthEvent } from "@/hooks/useSessionSync";
import { sanitizeRedirectPath } from "@/lib/security/redirects";

export default function AdminLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("vt_admin_email");
      if (saved) {
        setEmail(saved);
        setRememberMe(true);
      }
    } catch {
      /* storage unavailable: ignore */
    }
  }, []);

  function completeAdminNavigation() {
    invalidateApi("/api/session");
    broadcastAuthEvent("LOGIN");
    const next = new URLSearchParams(window.location.search).get("next");
    const target = sanitizeRedirectPath(next, "/admin", "admin");
    window.location.assign(target);
  }

  async function handleCredentials(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await apiFetch("/api/admin/login", jsonInit("POST", { email: email.trim(), password, rememberMe }));
      try {
        if (rememberMe) window.localStorage.setItem("vt_admin_email", email.trim());
        else window.localStorage.removeItem("vt_admin_email");
      } catch {
        /* storage unavailable: ignore */
      }

      completeAdminNavigation();
    } catch (err: any) {
      setError(err.status === 401 ? "Incorrect email or password." : err.message);
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      title="Admin sign in"
      subtitle="Restricted access for Visa Tracker administrators."
      points={[
        { icon: "inbox", text: "Review and approve new submissions" },
        { icon: "users", text: "Edit applicant records and statuses" },
        { icon: "bell", text: "Publish announcements to verified subscribers" },
      ]}
      footer={
        <Link href="/login" className="font-semibold text-ink-900 hover:underline">
          Applicant sign in instead
        </Link>
      }
    >
      {(
        <form onSubmit={handleCredentials} className="space-y-4" noValidate>
          <Field label="Email" htmlFor="email">
            <input
              id="email"
              type="email"
              inputMode="email"
              className="input !min-h-[44px]"
              autoComplete="username"
              placeholder="admin@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </Field>
          <Field label="Password" htmlFor="password">
            <PasswordInput
              id="password"
              value={password}
              onChange={setPassword}
              autoComplete="current-password"
              className="!min-h-[44px]"
              required
            />
          </Field>
          <div className="flex items-center justify-between gap-3 text-sm">
            <label className="inline-flex cursor-pointer items-center gap-2 text-ink-700">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-line-strong accent-[#111111]"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
              />
              Remember me
            </label>
            <Link href="/admin/forgot-password" className="font-medium text-ink-900 hover:underline">
              Forgot password?
            </Link>
          </div>
          {error && <Notice tone="error">{error}</Notice>}
          <Button type="submit" variant="primary" size="lg" fullWidth loading={loading} disabled={!email.trim() || !password}>
            Sign in
          </Button>
        </form>
      )}

    </AuthLayout>
  );
}
