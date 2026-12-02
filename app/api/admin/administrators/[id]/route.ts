import { NextRequest } from "next/server";
import { requireAdminManager } from "@/lib/auth/authorization";
import { AdminManagementError, applyAdminAction, removeAdmin } from "@/lib/auth/admin-management";
import { getRequestIp, getRequestUserAgent } from "@/lib/auth/audit-log";
import { privateJson } from "@/lib/security/cache-policy";

export const dynamic = "force-dynamic";

type Ctx = { params: { id: string } };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const auth = await requireAdminManager();
  if (!auth.ok) return auth.response;
  const body = await req.json().catch(() => null);
  try {
    const result = await applyAdminAction(auth.session, params.id, body, {
      ip: getRequestIp(req),
      userAgent: getRequestUserAgent(req),
    });
    return privateJson(result);
  } catch (err) {
    return fail(err);
  }
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const auth = await requireAdminManager();
  if (!auth.ok) return auth.response;
  const body = (await req.json().catch(() => null)) as { currentPassword?: string } | null;
  try {
    const result = await removeAdmin(auth.session, params.id, body?.currentPassword, {
      ip: getRequestIp(req),
      userAgent: getRequestUserAgent(req),
    });
    return privateJson(result);
  } catch (err) {
    return fail(err);
  }
}

function fail(err: unknown) {
  if (err instanceof AdminManagementError) return privateJson({ error: err.message }, { status: err.status });
  console.error("[admin-management]", err instanceof Error ? err.message : "unknown error");
  return privateJson({ error: "Something went wrong. Please try again." }, { status: 500 });
}
