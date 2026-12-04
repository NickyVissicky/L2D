import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { CSRF_COOKIE, newCsrfValue } from "./lib/csrf";

/**
 * Mints the CSRF double-submit cookie for reply pages when absent. Middleware
 * runs before the page render and is allowed to set cookies (a page render is
 * not, in Next 15), so the reply page reads the cookie and embeds the same
 * value in the form. A cross-site page cannot read the cookie and cannot
 * predict the token, so cookie == form-field is a valid same-site proof.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!pathname.match(/\/t\/[^/]+\/reply$/)) {
    return NextResponse.next();
  }

  const hasToken = request.cookies
    .get(CSRF_COOKIE)
    ?.value?.length;
  if (hasToken) return NextResponse.next();

  const response = NextResponse.next();
  response.cookies.set(CSRF_COOKIE, newCsrfValue(), {
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}

export const config = {
  // Reply pages only: /c/clans-and-guilds/t/<slug>/reply
  matcher: ["/c/clans-and-guilds/t/:path*/reply"],
};
