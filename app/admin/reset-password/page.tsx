"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AuthLayout from "@/components/AuthLayout";
import Field from "@/components/ui/Field";
import Button from "@/components/ui/Button";
import PasswordInput from "@/components/PasswordInput";
import PasswordStrength from "@/components/admin/security/PasswordStrength";
import { Notice } from "@/components/ui/States";
import { apiFetch, jsonInit } from "@/lib/api";
import { PASSWORD_RULES } from "@/lib/password";

export default function AdminResetPasswordPage() {
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get("token") || "");
  }, []);

  const valid = PASSWORD_RULES.every((r) => r.test(password));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return setError("The password does not meet every requirement yet.");
    if (password !== confirm) return setError("The two passwords do not match.");
    setError("");
    setLoading(true);
    try {
      await apiFetch("/api/admin/password/reset", jsonInit("POST", { token, newPassword: password }));
      setDone(true);
    } catch (err: any) {
      setError(err?.message || "Could not reset the password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Pick a long, unique password you do not use anywhere else."
      points={[
        { icon: "shield", text: "This link works once" },
        { icon: "lock", text: "You will be signed out everywhere else" },
      ]}
      footer={
        <Link href="/admin/login" className="font-semibold text-ink-900 hover:underline">
          Back to sign in
        </Link>
      }
    >
      {done ? (
        <div className="space-y-4">
          <Notice tone="success">Password updated. You can sign in with it now.</Notice>
          <Link href="/admin/login" className="btn-primary w-full text-center">
            Go to sign in
          </Link>
        </div>
      ) : token === "" ? (
        <Notice tone="error">This reset link is missing its token. Request a new one from the sign-in page.</Notice>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="New password" htmlFor="np">
            <PasswordInput id="np" value={password} onChange={setPassword} autoComplete="new-password" required />
          </Field>
          <Field label="Confirm new password" htmlFor="cp" error={confirm && confirm !== password ? "Does not match yet." : undefined}>
            <PasswordInput id="cp" value={confirm} onChange={setConfirm} autoComplete="new-password" required />
          </Field>
          <PasswordStrength password={password} />
          {error && <Notice tone="error">{error}</Notice>}
          <Button type="submit" variant="primary" size="lg" fullWidth loading={loading} disabled={!password || !confirm || token === null}>
            Update password
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
