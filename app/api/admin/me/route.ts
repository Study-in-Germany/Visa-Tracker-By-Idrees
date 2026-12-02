import { requireAdmin } from "@/lib/auth/authorization";
import { canManageAdmins, isSuperAdmin } from "@/lib/auth/admin-accounts";
import { privateJson } from "@/lib/security/cache-policy";

export const dynamic = "force-dynamic";

/** Server-derived view of the signed-in administrator. The UI only uses it to decide what to render. */
export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const s = auth.session;
  return privateJson({
    name: s.name,
    email: s.email,
    role: s.role,
    isSuperAdmin: isSuperAdmin(s),
    canManageAdmins: canManageAdmins(s),
  });
}
