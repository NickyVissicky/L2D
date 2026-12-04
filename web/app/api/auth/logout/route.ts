import { NextResponse } from "next/server";
import { SESSION_COOKIE, deleteSession } from "@/lib/auth";
import { isSameOriginPost, isSecureOrigin, requestOrigin } from "@/lib/origin";

export const dynamic = "force-dynamic";

/**
 * Logout — POST + no body side-effect, session row deleted (revokes the
 * cookie server-side, not just in the browser). Callers must gate this with
 * the same same-site/CSRF discipline as the reply route.
 */
export async function POST(request: Request): Promise<NextResponse> {
  if (!isSameOriginPost(request)) return new NextResponse(null, { status: 403 });
  const cookieHeader = request.headers.get("cookie") ?? "";
  const id = cookieHeader.match(
    new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`),
  )?.[1];
  if (id) await deleteSession(id);
  const res = NextResponse.redirect(new URL("/", requestOrigin(request)), 303);
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0, secure: isSecureOrigin(request) });
  return res;
}