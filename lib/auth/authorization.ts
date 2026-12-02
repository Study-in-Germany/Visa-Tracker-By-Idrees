import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE_NAME,
  APPLICANT_SESSION_COOKIE_NAME,
} from "./session-policy";
import {
  validateServerSession,
  type ValidatedAdminSession,
  type ValidatedApplicantSession,
} from "./session-store";
import { privateJson } from "@/lib/security/cache-policy";
import { canManageAdmins, isAdminRole, isSuperAdmin } from "./admin-accounts";

export async function getApplicantSession(opts?: {
  touch?: boolean;
}): Promise<ValidatedApplicantSession | null> {
  const token = cookies().get(APPLICANT_SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return validateServerSession(token, "APPLICANT", opts);
}

export async function getAdminSession(opts?: {
  touch?: boolean;
}): Promise<ValidatedAdminSession | null> {
  const token = cookies().get(ADMIN_SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return validateServerSession(token, "ADMIN", opts);
}

export async function requireApplicant(): Promise<
  | { ok: true; session: ValidatedApplicantSession }
  | { ok: false; response: NextResponse }
> {
  const session = await getApplicantSession();
  if (!session) {
    return {
      ok: false,
      response: privateJson({ error: "Please sign in to continue." }, { status: 401 }),
    };
  }
  return { ok: true, session };
}

export const PASSWORD_CHANGE_PATH = "/admin/change-password";

export async function requireAdmin(opts?: {
  /** Only the change-password endpoint may be used while a temporary password is still in force. */
  allowPasswordChangePending?: boolean;
}): Promise<
  | { ok: true; session: ValidatedAdminSession }
  | { ok: false; response: NextResponse }
> {
  const session = await getAdminSession();
  if (!session) {
    const applicant = await getApplicantSession({ touch: false });
    if (applicant) {
      return {
        ok: false,
        response: privateJson({ error: "Administrator access required." }, { status: 403 }),
      };
    }
    return {
      ok: false,
      response: privateJson({ error: "Please sign in to continue." }, { status: 401 }),
    };
  }
  if (!isAdminRole(session.role)) {
    return {
      ok: false,
      response: privateJson({ error: "Insufficient administrator permissions." }, { status: 403 }),
    };
  }
  if (session.mustChangePassword && !opts?.allowPasswordChangePending) {
    return {
      ok: false,
      response: privateJson(
        { error: "Change your temporary password to continue.", code: "PASSWORD_CHANGE_REQUIRED" },
        { status: 403 }
      ),
    };
  }
  return { ok: true, session };
}

/** Administrator account management: super admins, or admins explicitly granted `admins.manage`. */
export async function requireAdminManager(opts?: { superOnly?: boolean }): Promise<
  | { ok: true; session: ValidatedAdminSession }
  | { ok: false; response: NextResponse }
> {
  const auth = await requireAdmin();
  if (!auth.ok) return auth;
  const allowed = opts?.superOnly ? isSuperAdmin(auth.session) : canManageAdmins(auth.session);
  if (!allowed) {
    return {
      ok: false,
      response: privateJson({ error: "You don't have permission to manage administrators." }, { status: 403 }),
    };
  }
  return auth;
}

export async function requireApplicantPage(nextPath = "/dashboard"): Promise<ValidatedApplicantSession> {
  const session = await getApplicantSession();
  if (!session) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }
  return session;
}

export async function requireAdminPage(nextPath = "/admin"): Promise<ValidatedAdminSession> {
  const session = await getAdminSession();
  if (!session) {
    redirect(`/admin/login?next=${encodeURIComponent(nextPath)}`);
  }
  if (session.mustChangePassword && nextPath !== PASSWORD_CHANGE_PATH) {
    redirect(PASSWORD_CHANGE_PATH);
  }
  return session;
}
