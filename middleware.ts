import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE_NAME,
  APPLICANT_SESSION_COOKIE_NAME,
} from "@/lib/auth/session-policy";
import {
  PRIVATE_NO_STORE_HEADERS,
  applyPrivateNoStoreHeaders,
} from "@/lib/security/cache-policy";
import { isAdminPublicPath } from "@/lib/auth/admin-paths";
import { verifyCsrfOrigin } from "@/lib/security/csrf";

export const config = {
  matcher: [
    "/admin/:path*",
    "/dashboard/:path*",
    "/accommodation/new",
    "/accommodation/:id/edit",
    "/api/:path*",
  ],
};

/** Max declared request body per route family. Multipart upload/import routes need more than JSON endpoints. */
const MAX_JSON_BYTES = 1024 * 1024;
const MAX_MULTIPART_BYTES = 12 * 1024 * 1024;
const MULTIPART_ROUTES = [/^\/api\/uploads\//, /^\/api\/admin\/(imports|import-applicants|evidence)(\/|$)/, /^\/api\/admin\/email\/(imports\/parse|uploads\/local)(\/|$)/];
const BODY_METHODS = new Set(["POST", "PUT", "PATCH"]);

function exceedsBodyLimit(req: NextRequest, pathname: string): boolean {
  if (!BODY_METHODS.has(req.method)) return false;
  const declared = Number(req.headers.get("content-length") || 0);
  if (!Number.isFinite(declared) || declared <= 0) return false;
  const limit = MULTIPART_ROUTES.some((re) => re.test(pathname)) ? MAX_MULTIPART_BYTES : MAX_JSON_BYTES;
  return declared > limit;
}

function hasValidTokenShape(token: string | undefined | null): boolean {
  return typeof token === "string" && /^[a-f0-9]{64}$/.test(token);
}

function nextWithPathname(req: NextRequest, privateNoStore = false): NextResponse {
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-vt-pathname", req.nextUrl.pathname);
  const res = NextResponse.next({ request: { headers: requestHeaders } });
  return privateNoStore ? applyPrivateNoStoreHeaders(res) : res;
}

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  if (pathname.startsWith("/api/")) {
    // Cron endpoints authenticate with Bearer CRON_SECRET, not browser cookies
    // /api/email/public/ serves RFC 8058 one-click unsubscribe POSTs from mail providers (no Origin header, token-authenticated)
    if (!pathname.startsWith("/api/cron/") && !pathname.startsWith("/api/email/public/")) {
      if (!verifyCsrfOrigin(req)) {
        return NextResponse.json(
          { error: "Cross-origin request blocked." },
          { status: 403, headers: PRIVATE_NO_STORE_HEADERS }
        );
      }
    }

    if (exceedsBodyLimit(req, pathname)) {
      return NextResponse.json(
        { error: "Request is too large." },
        { status: 413, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const isPrivateApi =
      pathname === "/api/session" ||
      pathname.startsWith("/api/applicant/") ||
      pathname.startsWith("/api/admin/");
    return nextWithPathname(req, isPrivateApi);
  }

  if (pathname.startsWith("/admin")) {
    if (isAdminPublicPath(pathname)) {
      return nextWithPathname(req, true);
    }
    const token = req.cookies.get(ADMIN_SESSION_COOKIE_NAME)?.value;
    if (!hasValidTokenShape(token)) {
      const loginUrl = new URL("/admin/login", req.url);
      if (pathname !== "/admin" || search) {
        loginUrl.searchParams.set("next", `${pathname}${search}`);
      }
      return applyPrivateNoStoreHeaders(NextResponse.redirect(loginUrl));
    }
    return nextWithPathname(req, true);
  }

  if (pathname.startsWith("/dashboard")) {
    const token = req.cookies.get(APPLICANT_SESSION_COOKIE_NAME)?.value;
    if (!hasValidTokenShape(token)) {
      const loginUrl = new URL("/login", req.url);
      if (pathname !== "/dashboard" || search) {
        loginUrl.searchParams.set("next", `${pathname}${search}`);
      }
      return applyPrivateNoStoreHeaders(NextResponse.redirect(loginUrl));
    }
    return nextWithPathname(req, true);
  }

  if (pathname === "/accommodation/new" || /^\/accommodation\/[^/]+\/edit$/.test(pathname)) {
    const applicantToken = req.cookies.get(APPLICANT_SESSION_COOKIE_NAME)?.value;
    const adminToken = req.cookies.get(ADMIN_SESSION_COOKIE_NAME)?.value;
    if (!hasValidTokenShape(applicantToken) && !hasValidTokenShape(adminToken)) {
      const loginUrl = new URL("/login", req.url);
      loginUrl.searchParams.set("next", `${pathname}${search}`);
      return applyPrivateNoStoreHeaders(NextResponse.redirect(loginUrl));
    }
    return nextWithPathname(req, true);
  }

  return nextWithPathname(req, false);
}
