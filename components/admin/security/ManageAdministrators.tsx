"use client";

import { useEffect, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import Field from "@/components/ui/Field";
import PasswordInput from "@/components/PasswordInput";
import { Notice, ErrorState, LoadingBlock } from "@/components/ui/States";
import { TONES, timeAgo } from "@/components/admin/parts";
import AdminDialog from "./AdminDialog";
import PasswordStrength from "./PasswordStrength";
import { useApi, invalidateApi } from "@/hooks/useApi";
import { apiFetch, jsonInit } from "@/lib/api";
import { PASSWORD_RULES } from "@/lib/password";

type Admin = {
  id: string;
  name: string | null;
  email: string;
  role: "SUPER_ADMIN" | "ADMIN";
  canManageAdmins: boolean;
  status: "ACTIVE" | "SUSPENDED" | "PENDING_VERIFICATION";
  mustChangePassword: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  isSelf: boolean;
};

type DialogState =
  | { kind: "add" }
  | { kind: "edit" | "reset" | "role" | "suspend" | "activate" | "revoke" | "resend" | "remove"; admin: Admin }
  | null;

const LIST_URL = "/api/admin/administrators";

const roleLabel = (a: Pick<Admin, "role" | "canManageAdmins">) =>
  a.role === "SUPER_ADMIN" ? "Super administrator" : a.canManageAdmins ? "Administrator · manages admins" : "Administrator";

const STATUS: Record<Admin["status"], { label: string; tone: keyof typeof TONES }> = {
  ACTIVE: { label: "Active", tone: "green" },
  SUSPENDED: { label: "Suspended", tone: "red" },
  PENDING_VERIFICATION: { label: "Pending email", tone: "amber" },
};

function StatusBadge({ status }: { status: Admin["status"] }) {
  const s = STATUS[status];
  const t = TONES[s.tone];
  return <span className={`badge ${t.ring} ${t.text}`}>{s.label}</span>;
}

export default function ManageAdministrators({ isSuper, search = "", addNonce = 0 }: { isSuper: boolean; /** Text from the header search box. */ search?: string; /** Increment to open the Add Administrator dialog. */ addNonce?: number }) {
  const { data, error, loading } = useApi<{ administrators: Admin[] }>(LIST_URL);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuFor) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuFor(null);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenuFor(null);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [menuFor]);

  const needle = search.trim().toLowerCase();
  const admins = (data?.administrators ?? []).filter((a) => !needle || a.email.toLowerCase().includes(needle) || (a.name ?? "").toLowerCase().includes(needle));

  useEffect(() => {
    if (addNonce > 0) setDialog({ kind: "add" });
  }, [addNonce]);

  function done(message: string) {
    setDialog(null);
    setFlash(message);
    invalidateApi(LIST_URL);
  }

  function menuItems(a: Admin): { key: Exclude<NonNullable<DialogState>["kind"], "add">; label: string; icon: any; danger?: boolean }[] {
    const items: ReturnType<typeof menuItems> = [
      { key: "edit", label: "Edit administrator", icon: "edit" },
      { key: "reset", label: "Reset password", icon: "key" },
    ];
    if (!a.isSelf) items.push({ key: "role", label: "Change role", icon: "shield" });
    if (a.status === "PENDING_VERIFICATION") items.push({ key: "resend", label: "Resend verification email", icon: "mail" });
    if (!a.isSelf) items.push(a.status === "SUSPENDED" ? { key: "activate", label: "Activate account", icon: "checkCircle" } : { key: "suspend", label: "Suspend account", icon: "alert", danger: true });
    items.push({ key: "revoke", label: "Revoke active sessions", icon: "logout" });
    if (!a.isSelf) items.push({ key: "remove", label: "Remove administrator", icon: "trash", danger: true });
    return items;
  }

  return (
    <section className="card overflow-hidden" aria-label="Administrators">
      {flash && (
        <div className="border-b border-line p-3">
          <Notice tone="success">{flash}</Notice>
        </div>
      )}
      {loading && !data ? (
        <div className="p-4"><LoadingBlock label="Loading administrators" rows={3} /></div>
      ) : error && !data ? (
        <div className="p-4"><ErrorState error={error} onRetry={() => invalidateApi(LIST_URL)} /></div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-[13px]">
            <thead className="border-b border-line bg-paper text-[11px] uppercase tracking-wider text-mute">
              <tr>
                {["Name", "Email", "Role", "Status", "Last login", "Created", ""].map((h) => (
                  <th key={h || "actions"} scope="col" className="px-4 py-2.5 font-semibold">
                    {h || <span className="sr-only">Actions</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {admins.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-2.5 font-semibold text-ink-900">{a.name || "Unnamed"}{a.isSelf && <span className="ml-1.5 text-[11px] font-medium text-mute">(you)</span>}</td>
                  <td className="max-w-[240px] truncate px-4 py-2.5 text-ink-700">{a.email}</td>
                  <td className="whitespace-nowrap px-4 py-2.5">{roleLabel(a)}</td>
                  <td className="px-4 py-2.5">
                    <StatusBadge status={a.status} />
                    {a.mustChangePassword && <span className="ml-1.5 text-[11px] text-mute">Temp password</span>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-mute">{a.lastLoginAt ? timeAgo(a.lastLoginAt) : "Never"}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-mute">{new Date(a.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</td>
                  <td className="relative px-4 py-2.5 text-right">
                    <button
                      type="button"
                      aria-label={`Actions for ${a.email}`}
                      aria-haspopup="menu"
                      aria-expanded={menuFor === a.id}
                      onClick={() => setMenuFor(menuFor === a.id ? null : a.id)}
                      className="grid h-8 w-8 place-items-center rounded-lg text-mute hover:bg-paper-sunk hover:text-ink-900"
                    >
                      <Icon name="more" size={16} />
                    </button>
                    {menuFor === a.id && (
                      <div
                        ref={menuRef}
                        role="menu"
                        className="absolute right-4 top-11 z-20 w-60 overflow-hidden rounded-xl border border-line bg-paper-raised py-1 text-left shadow-lg"
                      >
                        {menuItems(a)
                          .filter((i) => isSuper || !(a.role === "SUPER_ADMIN"))
                          .map((i) => (
                            <button
                              key={i.key}
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setMenuFor(null);
                                setFlash(null);
                                setDialog({ kind: i.key, admin: a });
                              }}
                              className={`flex w-full items-center gap-2.5 px-3.5 py-2 text-[13px] hover:bg-paper-sunk ${i.danger ? "text-red-700" : "text-ink-800"}`}
                            >
                              <Icon name={i.icon} size={14} /> {i.label}
                            </button>
                          ))}
                        {!isSuper && a.role === "SUPER_ADMIN" && (
                          <p className="px-3.5 py-2 text-xs text-mute">Only a super administrator can manage this account.</p>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {!admins.length && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-mute">{needle ? "No administrators match your search." : "No administrators yet."}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {dialog?.kind === "add" && <AddDialog isSuper={isSuper} onClose={() => setDialog(null)} onDone={done} />}
      {dialog && dialog.kind !== "add" && (
        <ActionDialog state={dialog} isSuper={isSuper} onClose={() => setDialog(null)} onDone={done} />
      )}
    </section>
  );
}

function FooterButtons({ busy, submitLabel, danger, onCancel, disabled }: { busy: boolean; submitLabel: string; danger?: boolean; onCancel: () => void; disabled?: boolean }) {
  return (
    <div className="mt-5 flex gap-2">
      <button type="button" className="btn-secondary flex-1" onClick={onCancel} disabled={busy}>Cancel</button>
      <button type="submit" className={`${danger ? "btn-danger" : "btn-primary"} flex-1`} disabled={busy || disabled}>
        {busy ? "Working…" : submitLabel}
      </button>
    </div>
  );
}

function AddDialog({ isSuper, onClose, onDone }: { isSuper: boolean; onClose: () => void; onDone: (m: string) => void }) {
  const [f, setF] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    role: "ADMIN" as "ADMIN" | "SUPER_ADMIN",
    status: "ACTIVE" as "ACTIVE" | "SUSPENDED",
    canManageAdmins: false,
    mustChangePassword: true,
    currentPassword: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));
  const valid = PASSWORD_RULES.every((r) => r.test(f.password, f.email));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return setError("The password does not meet every requirement yet.");
    if (f.password !== f.confirmPassword) return setError("The two passwords do not match.");
    setError("");
    setBusy(true);
    try {
      const res = await apiFetch<{ admin: Admin; verificationEmailSent?: boolean }>(LIST_URL, jsonInit("POST", f));
      onDone(
        res.admin.status === "PENDING_VERIFICATION"
          ? `Account created for ${res.admin.email}. ${res.verificationEmailSent ? "A verification email was sent." : "The verification email could not be sent: use Resend verification email once mail is configured."} They can sign in after verifying.`
          : `Account created for ${res.admin.email}.`
      );
    } catch (err: any) {
      setError(err?.message || "Could not create the account.");
      setBusy(false);
    }
  }

  return (
    <AdminDialog title="Add administrator" description="Any valid email address works, whatever the provider." onClose={onClose} busy={busy} wide>
      <form onSubmit={submit} className="space-y-3.5" noValidate>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="Full name" htmlFor="ad-name" required>
            <input id="ad-name" className="input !min-h-[44px]" value={f.name} onChange={(e) => set("name", e.target.value)} autoComplete="off" required />
          </Field>
          <Field label="Email address" htmlFor="ad-email" required>
            <input id="ad-email" type="email" inputMode="email" className="input !min-h-[44px]" value={f.email} onChange={(e) => set("email", e.target.value)} autoComplete="off" required />
          </Field>
          <Field label="Password" htmlFor="ad-pw" required>
            <PasswordInput id="ad-pw" value={f.password} onChange={(v) => set("password", v)} autoComplete="new-password" required />
          </Field>
          <Field label="Confirm password" htmlFor="ad-cpw" required error={f.confirmPassword && f.confirmPassword !== f.password ? "Does not match yet." : undefined}>
            <PasswordInput id="ad-cpw" value={f.confirmPassword} onChange={(v) => set("confirmPassword", v)} autoComplete="new-password" required />
          </Field>
          <Field label="Administrator role" htmlFor="ad-role">
            <select id="ad-role" className="input !min-h-[44px]" value={f.role} onChange={(e) => set("role", e.target.value as any)}>
              <option value="ADMIN">Administrator</option>
              {isSuper && <option value="SUPER_ADMIN">Super administrator</option>}
            </select>
          </Field>
          <Field label="Account status" htmlFor="ad-status">
            <select id="ad-status" className="input !min-h-[44px]" value={f.status} onChange={(e) => set("status", e.target.value as any)}>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
            </select>
          </Field>
        </div>
        <PasswordStrength password={f.password} email={f.email} />
        <div className="space-y-2 text-[13px]">
          <label className="flex items-center gap-2">
            <input type="checkbox" className="h-4 w-4 accent-[#111111]" checked={f.mustChangePassword} onChange={(e) => set("mustChangePassword", e.target.checked)} />
            This is a temporary password: require a change at first sign-in
          </label>
          {isSuper && f.role === "ADMIN" && (
            <label className="flex items-center gap-2">
              <input type="checkbox" className="h-4 w-4 accent-[#111111]" checked={f.canManageAdmins} onChange={(e) => set("canManageAdmins", e.target.checked)} />
              Allow this administrator to manage other administrators
            </label>
          )}
        </div>
        <Field label="Your password" htmlFor="ad-me" required hint="Confirm it is you before creating an account.">
          <PasswordInput id="ad-me" value={f.currentPassword} onChange={(v) => set("currentPassword", v)} autoComplete="current-password" required />
        </Field>
        {error && <Notice tone="error">{error}</Notice>}
        <FooterButtons busy={busy} submitLabel="Create account" onCancel={onClose} disabled={!f.name.trim() || !f.email.trim() || !f.password || !f.currentPassword} />
      </form>
    </AdminDialog>
  );
}

function ActionDialog({
  state,
  isSuper,
  onClose,
  onDone,
}: {
  state: Exclude<DialogState, { kind: "add" } | null>;
  isSuper: boolean;
  onClose: () => void;
  onDone: (m: string) => void;
}) {
  const a = state.admin;
  const [name, setName] = useState(a.name || "");
  const [email, setEmail] = useState(a.email);
  const [newPassword, setNewPassword] = useState("");
  const [temporary, setTemporary] = useState(true);
  const [role, setRole] = useState<"ADMIN" | "SUPER_ADMIN">(a.role);
  const [canManage, setCanManage] = useState(a.canManageAdmins);
  const [currentPassword, setCurrentPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const emailChanged = email.trim().toLowerCase() !== a.email.toLowerCase();
  const needsPassword = state.kind !== "edit" || emailChanged;

  const copy: Record<typeof state.kind, { title: string; text: string; submit: string; danger?: boolean; done: string }> = {
    edit: { title: "Edit administrator", text: "Update the name or email address. Changing the email signs this administrator out.", submit: "Save changes", done: "Administrator updated." },
    reset: { title: "Reset password", text: `Set a new password for ${a.email}. They are signed out everywhere.`, submit: "Reset password", done: "Password reset. Share the new password through a secure channel." },
    role: { title: "Change role", text: `Change what ${a.email} is allowed to do. They are signed out so the change takes effect.`, submit: "Change role", done: "Role updated." },
    suspend: { title: "Suspend account?", text: `${a.email} is signed out immediately and cannot sign in until you activate the account again.`, submit: "Suspend", danger: true, done: "Account suspended." },
    activate: { title: "Activate account?", text: `${a.email} will be able to sign in again.`, submit: "Activate", done: "Account activated." },
    revoke: { title: "Revoke active sessions?", text: `Every device signed in as ${a.email} is signed out now.${a.isSelf ? " That includes this one." : ""}`, submit: "Revoke sessions", danger: true, done: "Sessions revoked." },
    resend: { title: "Resend verification email?", text: `A new single-use link is sent to ${a.email}. Older links stop working.`, submit: "Send email", done: "Verification email sent." },
    remove: { title: "Remove administrator?", text: `${a.email} is deleted permanently and signed out. This cannot be undone.`, submit: "Remove", danger: true, done: "Administrator removed." },
  };
  const c = copy[state.kind];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (state.kind === "reset" && !PASSWORD_RULES.every((r) => r.test(newPassword, a.email))) {
      return setError("The new password does not meet every requirement yet.");
    }
    setBusy(true);
    try {
      const url = `${LIST_URL}/${a.id}`;
      if (state.kind === "remove") {
        await apiFetch(url, jsonInit("DELETE", { currentPassword }));
      } else {
        const body: Record<string, unknown> = { currentPassword };
        switch (state.kind) {
          case "edit":
            body.action = "edit";
            body.name = name;
            if (emailChanged) body.email = email.trim();
            break;
          case "reset":
            body.action = "reset_password";
            body.newPassword = newPassword;
            body.mustChangePassword = temporary;
            break;
          case "role":
            body.action = "change_role";
            body.role = role;
            if (isSuper) body.canManageAdmins = role === "ADMIN" ? canManage : false;
            break;
          case "suspend":
            body.action = "suspend";
            break;
          case "activate":
            body.action = "activate";
            break;
          case "revoke":
            body.action = "revoke_sessions";
            break;
          case "resend":
            body.action = "resend_verification";
            break;
        }
        await apiFetch(url, jsonInit("PATCH", body));
      }
      onDone(c.done);
    } catch (err: any) {
      setError(err?.message || "That did not work. Please try again.");
      setBusy(false);
    }
  }

  return (
    <AdminDialog title={c.title} description={state.kind === "edit" || state.kind === "reset" || state.kind === "role" ? undefined : undefined} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="space-y-3.5" noValidate>
        <p className="text-sm leading-relaxed text-ink-600">{c.text}</p>

        {state.kind === "edit" && (
          <>
            <Field label="Full name" htmlFor="ed-name" required>
              <input id="ed-name" className="input !min-h-[44px]" value={name} onChange={(e) => setName(e.target.value)} required />
            </Field>
            <Field label="Email address" htmlFor="ed-email" required>
              <input id="ed-email" type="email" className="input !min-h-[44px]" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </Field>
          </>
        )}

        {state.kind === "reset" && (
          <>
            <Field label="New password" htmlFor="rp-new" required>
              <PasswordInput id="rp-new" value={newPassword} onChange={setNewPassword} autoComplete="new-password" required />
            </Field>
            <PasswordStrength password={newPassword} email={a.email} />
            <label className="flex items-center gap-2 text-[13px]">
              <input type="checkbox" className="h-4 w-4 accent-[#111111]" checked={temporary} onChange={(e) => setTemporary(e.target.checked)} />
              Require a password change at next sign-in
            </label>
          </>
        )}

        {state.kind === "role" && (
          <>
            <Field label="Administrator role" htmlFor="rl-role">
              <select id="rl-role" className="input !min-h-[44px]" value={role} onChange={(e) => setRole(e.target.value as any)}>
                <option value="ADMIN">Administrator</option>
                {isSuper && <option value="SUPER_ADMIN">Super administrator</option>}
              </select>
            </Field>
            {isSuper && role === "ADMIN" && (
              <label className="flex items-center gap-2 text-[13px]">
                <input type="checkbox" className="h-4 w-4 accent-[#111111]" checked={canManage} onChange={(e) => setCanManage(e.target.checked)} />
                Allow managing other administrators
              </label>
            )}
          </>
        )}

        {needsPassword && (
          <Field label="Your password" htmlFor="ac-me" required hint="Confirm it is you to continue.">
            <PasswordInput id="ac-me" value={currentPassword} onChange={setCurrentPassword} autoComplete="current-password" required />
          </Field>
        )}
        {error && <Notice tone="error">{error}</Notice>}
        <FooterButtons busy={busy} submitLabel={c.submit} danger={c.danger} onCancel={onClose} disabled={needsPassword && !currentPassword} />
      </form>
    </AdminDialog>
  );
}
