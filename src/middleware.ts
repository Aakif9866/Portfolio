import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Guards /admin and refreshes the Supabase session on /admin and /login, the only routes that
 * read it. Public pages don't run middleware at all, so they are served straight from the CDN;
 * page views are counted by the browser (src/components/visit-beacon.tsx).
 */
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isAdmin = pathname.startsWith("/admin");
  const isLogin = pathname === "/login";

  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  // Routing only: the cookie's session (refreshed here when it has expired) decides the redirect,
  // without a network call on every admin click. requireAdmin() verifies the user on the server
  // and RLS checks every query, so a forged cookie gets nowhere.
  const { data: { session } } = await supabase.auth.getSession();
  const user = session?.user ?? null;

  if (isAdmin && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  // A signed-in user on /login goes to the admin dashboard — unless /admin just sent them
  // back here as not allowlisted (?error=…); redirecting again would loop forever.
  if (isLogin && user && !request.nextUrl.searchParams.has("error")) {
    const url = request.nextUrl.clone();
    url.pathname = "/admin/site";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/admin/:path*", "/login"],
};
