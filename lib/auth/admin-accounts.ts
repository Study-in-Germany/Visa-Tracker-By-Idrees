import bcrypt from "bcryptjs";

export const ADMIN_ROLES = ["SUPER_ADMIN", "ADMIN"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];
export const PERMISSION_MANAGE_ADMINS = "admins.manage";

export const ADMIN_PASSWORD_COST = 12;

export function isAdminRole(role: string): role is AdminRole {
  return (ADMIN_ROLES as readonly string[]).includes(role);
}

export const isSuperAdmin = (a: { role: string }) => a.role === "SUPER_ADMIN";

/** Super administrators always can; plain administrators only when explicitly granted. */
export function canManageAdmins(a: { role: string; permissions?: string[] | null }): boolean {
  return a.role === "SUPER_ADMIN" || Boolean(a.permissions?.includes(PERMISSION_MANAGE_ADMINS));
}

export type AdminAccountStatus = "ACTIVE" | "SUSPENDED" | "PENDING_VERIFICATION";

export function accountStatus(u: { disabledAt: Date | null; emailVerifiedAt: Date | null }): AdminAccountStatus {
  if (u.disabledAt) return "SUSPENDED";
  if (!u.emailVerifiedAt) return "PENDING_VERIFICATION";
  return "ACTIVE";
}

export function hashAdminPassword(password: string): Promise<string> {
  return bcrypt.hash(password, ADMIN_PASSWORD_COST);
}

export function normalizeAdminEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * New administrators are active immediately: the creating administrator confirmed their own password and the new
 * account gets a temporary password that must be changed at first sign-in. Email verification before activation is
 * opt-in (ADMIN_REQUIRE_EMAIL_VERIFICATION=true) and behaves the same in every environment.
 */
export function requireEmailVerificationForNewAdmins(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.ADMIN_REQUIRE_EMAIL_VERIFICATION?.trim().toLowerCase() === "true";
}
