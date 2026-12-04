import { NextResponse } from "next/server";
import {
  authorizeUrl,
  randomState,
  STATE_COOKIE,
  STATE_TTL_MS,
} from "@/lib/auth-provider";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  const state = randomState();
  const res = NextResponse.redirect(authorizeUrl(state));
  res.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: false, // localhost http; flip to true behind https
    path: "/",
    maxAge: STATE_TTL_MS / 1000,
  });
  return res;
}