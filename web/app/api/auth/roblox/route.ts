import { NextResponse } from "next/server";
import {
  authorizeUrl,
  randomState,
  NONCE_COOKIE,
  STATE_COOKIE,
  STATE_TTL_MS,
} from "@/lib/auth-provider";
import { isSecureOrigin } from "@/lib/origin";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const state = randomState();
  const nonce = randomState();
  const res = NextResponse.redirect(authorizeUrl(state, nonce));
  const options = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isSecureOrigin(request), // https on l2d.lol, plain http on dev
    path: "/",
    maxAge: STATE_TTL_MS / 1000,
  };
  res.cookies.set(STATE_COOKIE, state, options);
  res.cookies.set(NONCE_COOKIE, nonce, options);
  return res;
}