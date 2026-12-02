"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AuthLayout from "@/components/AuthLayout";
import Button from "@/components/ui/Button";
import { Notice } from "@/components/ui/States";
import { apiFetch, jsonInit } from "@/lib/api";

export default function AdminVerifyEmailPage() {
  const [token, setToken] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get("token") || "");
  }, []);

  async function verify() {
    setError("");
    setLoading(true);
    try {
      await apiFetch("/api/admin/verify-email", jsonInit("POST", { token }));
      setDone(true);
    } catch (err: any) {
      setError(err?.message || "Could not verify this email address.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      title="Verify your email"
      subtitle="Confirm this address to activate your administrator account."
      points={[{ icon: "shield", text: "Accounts stay inactive until the email is verified" }]}
      footer={
        <Link href="/admin/login" className="font-semibold text-ink-900 hover:underline">
          Back to sign in
        </Link>
      }
    >
      {done ? (
        <div className="space-y-4">
          <Notice tone="success">Email verified. Your account is active.</Notice>
          <Link href="/admin/login" className="btn-primary w-full text-center">
            Go to sign in
          </Link>
        </div>
      ) : token === "" ? (
        <Notice tone="error">This verification link is missing its token.</Notice>
      ) : (
        <div className="space-y-4">
          {error && <Notice tone="error">{error}</Notice>}
          <Button type="button" variant="primary" size="lg" fullWidth loading={loading} disabled={token === null} onClick={verify}>
            Verify email address
          </Button>
        </div>
      )}
    </AuthLayout>
  );
}
