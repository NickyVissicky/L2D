import { NextResponse } from "next/server";
import {
  exchangeCode,
  verifyIdToken,
  finishLogin,
  STATE_COOKIE,
} from "@/lib/auth-provider";
import { SESSION_COOKIE } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");

  const failClosed = () => {
    const res = NextResponse.redirect(new URL("/", request.url));
    // Consume the state cookie regardless of outcome (non-replayable).
    res.cookies.set(STATE_COOKIE, "", { path: "/", maxAge: 0 });
    return res;
  };

  // Roblox reports a denied/errored authorization with an error param.
  if (error || !code || !state) return failClosed();

  const stateCookie = request.headers.get("cookie")?.match(
    new RegExp(`(?:^|;\\s*)${STATE_COOKIE}=([^;]+)`),
  )?.[1];
  // State must match the cookie we set on authorize, consumed once.
  if (!stateCookie || stateCookie !== state) {
    return failClosed();
  }

  const res = failClosed(); // always clear the state cookie
  try {
    const tokens = await exchangeCode(code);
    const identity = await verifyIdToken(tokens.id_token, state);
    const sessionId = await finishLogin(identity);
    res.cookies.set(SESSION_COOKIE, sessionId, {
      httpOnly: true,
      sameSite: "lax",
      secure: false, // localhost http; flip true behind https
      path: "/",
      maxAge: 30 * 24 * 3600, // matches absolute session expiry
    });
    return res;
  } catch (err) {
    console.error("oauth callback failed:", err);
    return failClosed();
  }
}