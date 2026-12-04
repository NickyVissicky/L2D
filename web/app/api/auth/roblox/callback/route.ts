import { NextResponse, type NextRequest } from "next/server";
import {
  exchangeCode,
  verifyIdToken,
  finishLogin,
  NONCE_COOKIE,
  STATE_COOKIE,
} from "@/lib/auth-provider";
import { SESSION_COOKIE } from "@/lib/auth";
import { isSecureOrigin, requestOrigin } from "@/lib/origin";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");

  const failClosed = () => {
    // Redirect base comes from the allowlisted Host header, never
    // request.url (that resolves to localhost behind the proxy and would
    // strand a production login on a dead origin).
    const res = NextResponse.redirect(new URL("/", requestOrigin(request)));
    // Consume the state cookie regardless of outcome (non-replayable).
    for (const key of [STATE_COOKIE, NONCE_COOKIE]) {
      res.cookies.set(key, "", { path: "/", maxAge: 0, secure: isSecureOrigin(request) });
    }
    return res;
  };

  // Roblox reports a denied/errored authorization with an error param.
  if (error || !code || !state) return failClosed();

  const stateCookie = request.cookies.get(STATE_COOKIE)?.value;
  const nonce = request.cookies.get(NONCE_COOKIE)?.value;
  // State must match the cookie we set on authorize, consumed once.
  if (!stateCookie || stateCookie !== state || !nonce) {
    return failClosed();
  }

  const res = failClosed(); // always clear the state cookie
  try {
    const tokens = await exchangeCode(code);
    const identity = await verifyIdToken(tokens.id_token, nonce);
    const sessionId = await finishLogin(identity);
    res.cookies.set(SESSION_COOKIE, sessionId, {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureOrigin(request),
      path: "/",
      maxAge: 30 * 24 * 3600, // matches absolute session expiry
    });
    return res;
  } catch (err) {
    console.error("oauth callback failed:", err);
    return failClosed();
  }
}