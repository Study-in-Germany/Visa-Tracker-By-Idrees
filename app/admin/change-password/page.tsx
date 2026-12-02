"use client";

import { useState } from "react";
import AuthLayout from "@/components/AuthLayout";
import Field from "@/components/ui/Field";
import Button from "@/components/ui/Button";
import PasswordInput from "@/components/PasswordInput";
import PasswordStrength from "@/components/admin/security/PasswordStrength";
import { Notice } from "@/components/ui/States";
import { apiFetch, jsonInit } from "@/lib/api";
import { PASSWORD_RULES } from "@/lib/password";

/** Shown to administrators signing in with a temporary password. The server blocks everything else until this is done. */
export default function AdminChangePasswordPage() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const valid = PASSWORD_RULES.every((r) => r.test(next));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return setError("The new password does not meet every requirement yet.");
    if (next !== confirm) return setError("The two new passwords do not match.");
    setError("");
    setLoading(true);
    try {
      await apiFetch("/api/admin/password", jsonInit("POST", { currentPassword: current, newPassword: next }));
      window.location.assign("/admin");
    } catch (err: any) {
      setError(err?.message || "Could not update the password.");
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      title="Set your own password"
      subtitle="You signed in with a temporary password. Choose a new one to continue."
      points={[{ icon: "lock", text: "Your temporary password stops working afterwards" }]}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Temporary password" htmlFor="cur">
          <PasswordInput id="cur" value={current} onChange={setCurrent} autoComplete="current-password" required />
        </Field>
        <Field label="New password" htmlFor="np">
          <PasswordInput id="np" value={next} onChange={setNext} autoComplete="new-password" required />
        </Field>
        <Field label="Confirm new password" htmlFor="cp" error={confirm && confirm !== next ? "Does not match yet." : undefined}>
          <PasswordInput id="cp" value={confirm} onChange={setConfirm} autoComplete="new-password" required />
        </Field>
        <PasswordStrength password={next} />
        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" variant="primary" size="lg" fullWidth loading={loading} disabled={!current || !next || !confirm}>
          Save and continue
        </Button>
      </form>
    </AuthLayout>
  );
}
