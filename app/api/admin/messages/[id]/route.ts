import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/authorization";
import { privateJson } from "@/lib/security/cache-policy";
import { audit, badRequest, guardAdmin } from "@/lib/german/admin";
import { contactStatusPatchSchema } from "@/lib/contact/validation";

type Ctx = { params: { id: string } };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const message = await prisma.contactMessage.findUnique({
    where: { id: params.id },
    // idempotencyKey, contentHash and submitterHash are internal and never returned.
    select: {
      id: true, name: true, email: true, category: true, subject: true, message: true, status: true,
      notifyStatus: true, notifyAttempts: true, notifyError: true, notifiedAt: true,
      readAt: true, resolvedAt: true, archivedAt: true, createdAt: true,
    },
  });
  if (!message) return privateJson({ error: "Message not found." }, { status: 404 });
  return privateJson({ message });
}

/** Moves a message between New / Read / Resolved / Archived. */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const guard = await guardAdmin(req);
  if (!guard.ok) return guard.response;
  const parsed = contactStatusPatchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.flatten());

  const { status } = parsed.data;
  const now = new Date();
  try {
    const updated = await prisma.contactMessage.update({
      where: { id: params.id },
      data: {
        status,
        // New = unread again; Read/Resolved = seen; Archived keeps whatever it already had.
        ...(status === "NEW" ? { readAt: null, resolvedAt: null, archivedAt: null } : {}),
        ...(status === "READ" ? { readAt: now, resolvedAt: null, archivedAt: null } : {}),
        ...(status === "RESOLVED" ? { readAt: now, resolvedAt: now, archivedAt: null } : {}),
        ...(status === "ARCHIVED" ? { archivedAt: now } : {}),
      },
      select: { id: true, status: true, readAt: true, resolvedAt: true, archivedAt: true },
    });
    await audit(req, guard.session.adminUserId, "CONTACT_MESSAGE_STATUS", params.id, { status });
    return privateJson({ message: updated });
  } catch (e) {
    if ((e as { code?: string }).code === "P2025") return privateJson({ error: "Message not found." }, { status: 404 });
    throw e;
  }
}
