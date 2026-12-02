import { NextRequest } from "next/server";
import { requireAdminManager } from "@/lib/auth/authorization";
import { AdminManagementError, createAdmin, listAdmins } from "@/lib/auth/admin-management";
import { getRequestIp, getRequestUserAgent } from "@/lib/auth/audit-log";
import { privateJson } from "@/lib/security/cache-policy";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminManager();
  if (!auth.ok) return auth.response;
  try {
    return privateJson({ administrators: await listAdmins(auth.session) });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminManager();
  if (!auth.ok) return auth.response;
  const body = await req.json().catch(() => null);
  try {
    const result = await createAdmin(auth.session, body, {
      ip: getRequestIp(req),
      userAgent: getRequestUserAgent(req),
    });
    return privateJson(result, { status: 201 });
  } catch (err) {
    return fail(err);
  }
}

function fail(err: unknown) {
  if (err instanceof AdminManagementError) return privateJson({ error: err.message }, { status: err.status });
  console.error("[admin-management]", err instanceof Error ? err.message : "unknown error");
  return privateJson({ error: "Something went wrong. Please try again." }, { status: 500 });
}
