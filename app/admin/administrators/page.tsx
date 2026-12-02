import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { requireAdminPage } from "@/lib/auth/authorization";
import { canManageAdmins } from "@/lib/auth/admin-accounts";
import AdministratorsView from "./AdministratorsView";

export const dynamic = "force-dynamic";

/** Server-side gate: only administrators allowed to manage accounts get this page. The API enforces the same rule. */
export default async function AdministratorsPage() {
  const pathname = headers().get("x-vt-pathname") || "/admin/administrators";
  const session = await requireAdminPage(pathname);
  if (!canManageAdmins(session)) redirect("/admin");
  return <AdministratorsView isSuper={session.role === "SUPER_ADMIN"} />;
}
