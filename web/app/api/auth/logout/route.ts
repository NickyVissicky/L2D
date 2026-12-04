import { NextResponse } from "next/server";
import { SESSION_COOKIE, deleteSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Logout — POST + no body side-effect, session row deleted (revokes the
 * cookie server-side, not just in the browser). Callers must gate this with
 * the same same-site/CSRF discipline as the reply route.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const cookieHeader = request.headers.get("cookie") ?? "";
  const id = cookieHeader.match(
    new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`),
  )?.[1];
  if (id) await deleteSession(id);
  const res = NextResponse.redirect(new URL("/", request.url));
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}