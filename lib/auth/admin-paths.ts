/** Admin pages reachable without an admin session (client-safe, no server imports). */
export const ADMIN_PUBLIC_PATHS = [
  "/admin/login",
  "/admin/forgot-password",
  "/admin/reset-password",
  "/admin/verify-email",
] as const;

/** Signed-in-only admin page that must render without the admin shell (forced password change). */
export const ADMIN_CHANGE_PASSWORD_PATH = "/admin/change-password";

export function isAdminPublicPath(pathname: string): boolean {
  return (ADMIN_PUBLIC_PATHS as readonly string[]).includes(pathname);
}

/** Pages that use the focused auth layout instead of the admin shell. */
export function isAdminAuthPath(pathname: string): boolean {
  return isAdminPublicPath(pathname) || pathname === ADMIN_CHANGE_PASSWORD_PATH;
}
