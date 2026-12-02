import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { rateLimitPersistent } from "@/lib/rate-limit";
import { adminPasswordProblem } from "./password-check";
import { createAuthGrant } from "./grants";
import { logAuthEvent } from "./audit-log";
import { sendAdminLinkEmail, sendAdminNoticeEmail } from "./admin-mail";
import { revokeAllSessionsForSubject } from "./session-store";
import {
  ADMIN_ROLES,
  PERMISSION_MANAGE_ADMINS,
  accountStatus,
  canManageAdmins,
  hashAdminPassword,
  isSuperAdmin,
  normalizeAdminEmail,
  requireEmailVerificationForNewAdmins,
  type AdminRole,
} from "./admin-accounts";

export class AdminManagementError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message);
  }
}

export type ManagementActor = {
  adminUserId: string;
  email: string;
  role: string;
  permissions: string[];
};

type RequestMeta = { ip?: string | null; userAgent?: string | null };

const VERIFY_TTL_MIN = 24 * 60;

export const adminDtoSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  permissions: true,
  disabledAt: true,
  emailVerifiedAt: true,
  mustChangePassword: true,
  createdAt: true,
  lastLoginAt: true,
} as const;

export function toAdminDto(
  u: {
    id: string;
    name: string | null;
    email: string;
    role: string;
    permissions: string[];
    disabledAt: Date | null;
    emailVerifiedAt: Date | null;
    mustChangePassword: boolean;
    createdAt: Date;
    lastLoginAt: Date | null;
  },
  actorId?: string
) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    canManageAdmins: canManageAdmins(u),
    status: accountStatus(u),
    mustChangePassword: u.mustChangePassword,
    createdAt: u.createdAt.toISOString(),
    lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
    isSelf: actorId === u.id,
  };
}

/** Sensitive actions need the actor's current password (recent authentication), rate limited per actor. */
export async function verifyReauth(actorId: string, password: string | undefined): Promise<void> {
  if (!password) throw new AdminManagementError("Confirm with your current password.", 400);
  const limit = await rateLimitPersistent(`admin-reauth:${actorId}`, 8, 10 * 60_000);
  if (!limit.ok) throw new AdminManagementError("Too many password confirmations. Try again later.", 429);
  const me = await prisma.adminUser.findUnique({ where: { id: actorId }, select: { passwordHash: true } });
  if (!me || !(await bcrypt.compare(password, me.passwordHash))) {
    throw new AdminManagementError("Your password is incorrect.", 403);
  }
}

function assertManager(actor: ManagementActor) {
  if (!canManageAdmins(actor)) {
    throw new AdminManagementError("You don't have permission to manage administrators.", 403);
  }
}

/** A delegated manager may only act on plain administrators; super admins may act on anyone. */
function assertCanTouch(actor: ManagementActor, target: { id: string; role: string }) {
  if (target.role === "SUPER_ADMIN" && !isSuperAdmin(actor)) {
    throw new AdminManagementError("Only a super administrator can manage a super administrator.", 403);
  }
}

function permissionsFor(actor: ManagementActor, requested: boolean | undefined, role: AdminRole): string[] {
  if (role === "SUPER_ADMIN") return [];
  if (!requested) return [];
  if (!isSuperAdmin(actor)) {
    throw new AdminManagementError("Only a super administrator can grant account-management permission.", 403);
  }
  return [PERMISSION_MANAGE_ADMINS];
}

export const createAdminSchema = z.object({
  name: z.string().trim().min(1, "Enter a full name.").max(100),
  email: z.string().trim().email("Enter a valid email address.").max(254),
  password: z.string().min(1).max(200),
  confirmPassword: z.string().min(1).max(200),
  role: z.enum(ADMIN_ROLES),
  status: z.enum(["ACTIVE", "SUSPENDED"]).default("ACTIVE"),
  canManageAdmins: z.boolean().optional(),
  /** Temporary password: the new administrator must choose their own at first sign-in. */
  mustChangePassword: z.boolean().default(true),
  currentPassword: z.string().min(1).max(200),
});

export async function listAdmins(actor: ManagementActor) {
  assertManager(actor);
  const rows = await prisma.adminUser.findMany({ orderBy: { createdAt: "asc" }, select: adminDtoSelect });
  return rows.map((r) => toAdminDto(r, actor.adminUserId));
}

export async function createAdmin(
  actor: ManagementActor,
  rawInput: unknown,
  meta: RequestMeta = {}
) {
  assertManager(actor);
  const parsed = createAdminSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminManagementError(parsed.error.issues[0]?.message || "Invalid input.", 400);
  }
  const input = parsed.data;
  if (input.role === "SUPER_ADMIN" && !isSuperAdmin(actor)) {
    throw new AdminManagementError("Only a super administrator can create another super administrator.", 403);
  }
  await verifyReauth(actor.adminUserId, input.currentPassword);

  if (input.password !== input.confirmPassword) throw new AdminManagementError("The passwords don't match.", 400);
  const email = normalizeAdminEmail(input.email);
  const problem = await adminPasswordProblem(input.password, email);
  if (problem) throw new AdminManagementError(`Password ${problem}.`, 400);
  const permissions = permissionsFor(actor, input.canManageAdmins, input.role);

  const dup = await prisma.adminUser.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true },
  });
  if (dup) throw new AdminManagementError("An administrator with this email already exists.", 409);

  const needsVerification = requireEmailVerificationForNewAdmins();
  const now = new Date();
  let created;
  try {
    created = await prisma.adminUser.create({
      data: {
        name: input.name,
        email,
        passwordHash: await hashAdminPassword(input.password),
        role: input.role,
        permissions,
        disabledAt: input.status === "SUSPENDED" ? now : null,
        emailVerifiedAt: needsVerification ? null : now,
        mustChangePassword: input.mustChangePassword,
        createdById: actor.adminUserId,
      },
      select: adminDtoSelect,
    });
  } catch (err) {
    if ((err as { code?: string })?.code === "P2002") {
      throw new AdminManagementError("An administrator with this email already exists.", 409);
    }
    throw err;
  }

  let verificationEmailSent: boolean | undefined;
  if (needsVerification) verificationEmailSent = await issueVerification(created.id, created.email, created.name);
  else if (input.status === "ACTIVE") void sendAdminNoticeEmail({ to: created.email, name: created.name, event: "created" });

  await logAuthEvent({
    eventType: "ADMIN_ACCOUNT_CREATED",
    actorType: "ADMIN",
    actorId: actor.adminUserId,
    targetId: created.id,
    ip: meta.ip,
    userAgent: meta.userAgent,
    metadata: { role: created.role, status: input.status, needsVerification, verificationEmailSent },
  });
  return { admin: toAdminDto(created, actor.adminUserId), verificationEmailSent };
}

async function issueVerification(adminUserId: string, email: string, name: string | null): Promise<boolean> {
  await prisma.authGrant.updateMany({
    where: { adminUserId, purpose: "ADMIN_EMAIL_VERIFY", consumedAt: null },
    data: { consumedAt: new Date() },
  });
  const grant = await createAuthGrant({
    purpose: "ADMIN_EMAIL_VERIFY",
    email,
    subjectIds: [adminUserId],
    adminUserId,
    ttlMs: VERIFY_TTL_MIN * 60_000,
  });
  return sendAdminLinkEmail({ to: email, name, kind: "verify-email", token: grant.rawToken, expiresMinutes: VERIFY_TTL_MIN });
}

export const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("edit"), name: z.string().trim().min(1).max(100), email: z.string().trim().email().max(254).optional() }),
  z.object({ action: z.literal("reset_password"), newPassword: z.string().min(1).max(200), mustChangePassword: z.boolean().default(true) }),
  z.object({ action: z.literal("change_role"), role: z.enum(ADMIN_ROLES), canManageAdmins: z.boolean().optional() }),
  z.object({ action: z.literal("activate") }),
  z.object({ action: z.literal("suspend") }),
  z.object({ action: z.literal("revoke_sessions") }),
  z.object({ action: z.literal("resend_verification") }),
]);

const SELF_BLOCKED = new Set(["suspend", "change_role"]);

/**
 * True when removing `targetId` from the pool of active super administrators would leave none.
 * Runs inside the caller's serializable transaction.
 */
export async function wouldLeaveNoActiveSuper(tx: Pick<typeof prisma, "adminUser">, targetId: string): Promise<boolean> {
  const others = await tx.adminUser.count({
    where: { role: "SUPER_ADMIN", disabledAt: null, emailVerifiedAt: { not: null }, id: { not: targetId } },
  });
  return others === 0;
}

export async function applyAdminAction(
  actor: ManagementActor,
  targetId: string,
  rawInput: unknown,
  meta: RequestMeta = {}
) {
  assertManager(actor);
  const parsed = actionSchema.safeParse(rawInput);
  if (!parsed.success) throw new AdminManagementError("Invalid request.", 400);
  const input = parsed.data;
  const currentPassword = (rawInput as { currentPassword?: string })?.currentPassword;
  const isSelf = targetId === actor.adminUserId;

  if (isSelf && SELF_BLOCKED.has(input.action)) {
    throw new AdminManagementError("You can't do that to your own account.", 400);
  }

  const target = await prisma.adminUser.findUnique({ where: { id: targetId }, select: adminDtoSelect });
  if (!target) throw new AdminManagementError("Administrator not found.", 404);
  assertCanTouch(actor, target);
  if (input.action !== "edit" || input.email) await verifyReauth(actor.adminUserId, currentPassword);

  const audit = (eventType: string, metadata?: Record<string, unknown>) =>
    logAuthEvent({
      eventType,
      actorType: "ADMIN",
      actorId: actor.adminUserId,
      targetId,
      ip: meta.ip,
      userAgent: meta.userAgent,
      metadata,
    });

  switch (input.action) {
    case "edit": {
      const data: { name: string; email?: string; emailVerifiedAt?: null } = { name: input.name };
      let verifyAgain = false;
      if (input.email && normalizeAdminEmail(input.email) !== target.email) {
        const email = normalizeAdminEmail(input.email);
        const dup = await prisma.adminUser.findFirst({
          where: { email: { equals: email, mode: "insensitive" }, id: { not: targetId } },
          select: { id: true },
        });
        if (dup) throw new AdminManagementError("An administrator with this email already exists.", 409);
        data.email = email;
        if (requireEmailVerificationForNewAdmins()) {
          data.emailVerifiedAt = null;
          verifyAgain = true;
        }
      }
      if (verifyAgain && isSelf) {
        throw new AdminManagementError("Ask another administrator to change your email address.", 400);
      }
      await prisma.adminUser.update({ where: { id: targetId }, data });
      if (data.email) await revokeAllSessionsForSubject("ADMIN", targetId, "EMAIL_CHANGED");
      if (verifyAgain) await issueVerification(targetId, data.email!, input.name);
      await audit("ADMIN_ACCOUNT_EDITED", { emailChanged: Boolean(data.email) });
      break;
    }
    case "reset_password": {
      const problem = await adminPasswordProblem(input.newPassword, target.email);
      if (problem) throw new AdminManagementError(`Password ${problem}.`, 400);
      await prisma.adminUser.update({
        where: { id: targetId },
        data: {
          passwordHash: await hashAdminPassword(input.newPassword),
          tokenVersion: { increment: 1 },
          mustChangePassword: input.mustChangePassword,
        },
      });
      await revokeAllSessionsForSubject("ADMIN", targetId, "PASSWORD_RESET_BY_ADMIN");
      await audit("ADMIN_PASSWORD_RESET_BY_ADMIN", { mustChange: input.mustChangePassword });
      void sendAdminNoticeEmail({ to: target.email, name: target.name, event: "password_reset_by_admin" });
      break;
    }
    case "change_role": {
      if (input.role === "SUPER_ADMIN" && !isSuperAdmin(actor)) {
        throw new AdminManagementError("Only a super administrator can assign the super administrator role.", 403);
      }
      const permissions = permissionsFor(actor, input.canManageAdmins, input.role);
      // A delegated manager may not alter permissions they cannot grant.
      if (!isSuperAdmin(actor) && input.canManageAdmins !== undefined && input.canManageAdmins !== canManageAdmins(target)) {
        throw new AdminManagementError("Only a super administrator can change account-management permission.", 403);
      }
      await prisma.$transaction(
        async (tx) => {
          if (target.role === "SUPER_ADMIN" && input.role !== "SUPER_ADMIN" && !target.disabledAt) {
            if (await wouldLeaveNoActiveSuper(tx, targetId)) {
              throw new AdminManagementError("At least one active super administrator must remain.", 409);
            }
          }
          await tx.adminUser.update({
            where: { id: targetId },
            data: {
              role: input.role,
              permissions: isSuperAdmin(actor) ? permissions : target.permissions,
            },
          });
        },
        { isolationLevel: "Serializable" }
      );
      await revokeAllSessionsForSubject("ADMIN", targetId, "ROLE_CHANGED");
      await audit("ADMIN_ROLE_CHANGED", { from: target.role, to: input.role });
      void sendAdminNoticeEmail({ to: target.email, name: target.name, event: "role_changed" });
      break;
    }
    case "suspend": {
      await prisma.$transaction(
        async (tx) => {
          if (target.role === "SUPER_ADMIN" && !target.disabledAt && (await wouldLeaveNoActiveSuper(tx, targetId))) {
            throw new AdminManagementError("At least one active super administrator must remain.", 409);
          }
          await tx.adminUser.update({ where: { id: targetId }, data: { disabledAt: new Date() } });
        },
        { isolationLevel: "Serializable" }
      );
      await revokeAllSessionsForSubject("ADMIN", targetId, "ACCOUNT_SUSPENDED");
      await audit("ADMIN_ACCOUNT_SUSPENDED");
      void sendAdminNoticeEmail({ to: target.email, name: target.name, event: "suspended" });
      break;
    }
    case "activate": {
      await prisma.adminUser.update({ where: { id: targetId }, data: { disabledAt: null } });
      await audit("ADMIN_ACCOUNT_ACTIVATED");
      void sendAdminNoticeEmail({ to: target.email, name: target.name, event: "activated" });
      break;
    }
    case "revoke_sessions": {
      const count = await revokeAllSessionsForSubject("ADMIN", targetId, "REVOKED_BY_ADMIN");
      await audit("ADMIN_SESSIONS_REVOKED", { count });
      void sendAdminNoticeEmail({ to: target.email, name: target.name, event: "sessions_revoked" });
      break;
    }
    case "resend_verification": {
      if (target.emailVerifiedAt) throw new AdminManagementError("This email address is already verified.", 400);
      const sent = await issueVerification(targetId, target.email, target.name);
      await audit("ADMIN_VERIFICATION_RESENT", { sent });
      break;
    }
  }

  const updated = await prisma.adminUser.findUnique({ where: { id: targetId }, select: adminDtoSelect });
  return { admin: toAdminDto(updated!, actor.adminUserId) };
}

export async function removeAdmin(
  actor: ManagementActor,
  targetId: string,
  currentPassword: string | undefined,
  meta: RequestMeta = {}
) {
  assertManager(actor);
  if (targetId === actor.adminUserId) throw new AdminManagementError("You can't remove your own account.", 400);
  const target = await prisma.adminUser.findUnique({ where: { id: targetId }, select: adminDtoSelect });
  if (!target) throw new AdminManagementError("Administrator not found.", 404);
  assertCanTouch(actor, target);
  await verifyReauth(actor.adminUserId, currentPassword);

  await prisma.$transaction(
    async (tx) => {
      if (target.role === "SUPER_ADMIN" && !target.disabledAt && (await wouldLeaveNoActiveSuper(tx, targetId))) {
        throw new AdminManagementError("At least one active super administrator must remain.", 409);
      }
      await tx.adminUser.delete({ where: { id: targetId } });
    },
    { isolationLevel: "Serializable" }
  );
  await logAuthEvent({
    eventType: "ADMIN_ACCOUNT_REMOVED",
    actorType: "ADMIN",
    actorId: actor.adminUserId,
    targetId,
    ip: meta.ip,
    userAgent: meta.userAgent,
    metadata: { role: target.role },
  });
  return { ok: true };
}
