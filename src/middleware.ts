import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { hasPermission } from "@/lib/permissions";
import type { PermissionKey, UserRole } from "@/types/auth";

const AUTH_ROUTES = [
  "/giris",
  "/kayit",
  "/sifremi-unuttum",
  "/sifre-guncelle",
  "/auth/callback",
];

const MODULE_ROUTE_PERMISSIONS: Array<{
  prefix: string;
  permission: PermissionKey;
}> = [
  { prefix: "/projeler", permission: "projects.view" },
  { prefix: "/gunluk-is-plani", permission: "work_plans.view" },
  { prefix: "/personel", permission: "personnel.view" },
  { prefix: "/puantaj", permission: "attendance.view" },
  { prefix: "/imalatlar", permission: "productions.view" },
  { prefix: "/notlar", permission: "notes.view" },
  { prefix: "/proje-arsivi", permission: "projects.view" },
  { prefix: "/araclar", permission: "vehicles.view" },
  { prefix: "/stok", permission: "inventory.view" },
  { prefix: "/zimmetler", permission: "assignments.view" },
  { prefix: "/raporlar", permission: "reports.view" },
  { prefix: "/kullanicilar", permission: "users.view" },
  { prefix: "/api/admin", permission: "users.view" },
];

function isRoute(pathname: string, route: string) {
  return pathname === route || pathname.startsWith(`${route}/`);
}

function toAppRole(databaseRole: string): UserRole | null {
  if (databaseRole === "site_chief") return "site_manager";
  if (databaseRole === "company_manager") return "company_officer";
  if (databaseRole === "accounting") return "accounting";
  return null;
}

/**
 * Supabase auth session'ını her istekte tazeler (token refresh).
 */
export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request: { headers: request.headers } });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return request.cookies.get(name)?.value;
        },
        set(name: string, value: string, options: CookieOptions) {
          response.cookies.set({ name, value, ...options });
        },
        remove(name: string, options: CookieOptions) {
          response.cookies.set({ name, value: "", ...options });
        },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();
  const pathname = request.nextUrl.pathname;
  const isAuthRoute = AUTH_ROUTES.some((route) => isRoute(pathname, route));
  const isPublicRoute = isAuthRoute || pathname === "/onay-bekleniyor";

  let redirectUrl: URL | null = null;
  if (!user && !isPublicRoute) {
    redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/giris";
    redirectUrl.search = "";
  } else if (user && pathname !== "/auth/callback") {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role,is_approved")
      .eq("id", user.id)
      .maybeSingle();

    const isApproved = profile?.is_approved === true && profile.role !== "pending";

    if (!isApproved && pathname !== "/onay-bekleniyor" && pathname !== "/sifre-guncelle") {
      redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/onay-bekleniyor";
      redirectUrl.search = "";
    } else if (
      isApproved &&
      (pathname === "/" ||
        pathname === "/giris" ||
        pathname === "/kayit" ||
        pathname === "/sifremi-unuttum" ||
        pathname === "/onay-bekleniyor")
    ) {
      redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/dashboard";
      redirectUrl.search = "";
    } else if (isApproved) {
      const restrictedRoute = MODULE_ROUTE_PERMISSIONS.find(({ prefix }) =>
        isRoute(pathname, prefix)
      );
      const appRole = toAppRole(profile.role);
      if (
        restrictedRoute &&
        (!appRole || !hasPermission({ role: appRole }, restrictedRoute.permission))
      ) {
        redirectUrl = request.nextUrl.clone();
        redirectUrl.pathname = "/dashboard";
        redirectUrl.search = "";
      }
    }
  }

  if (redirectUrl) {
    const redirectResponse = NextResponse.redirect(redirectUrl);
    response.cookies.getAll().forEach((cookie) => redirectResponse.cookies.set(cookie));
    return redirectResponse;
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
