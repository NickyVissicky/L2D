import type { NextRequest } from "next/server";
import { resolveAuthor, SESSION_COOKIE } from "@/lib/auth";
import { isSameOriginPost } from "@/lib/origin";

export async function POST(request: NextRequest) {
  if (!isSameOriginPost(request)) return new Response(null, { status: 403 });
  const user = await resolveAuthor(request.cookies.get(SESSION_COOKIE)?.value ?? null);
  return new Response(null, { status: user ? 204 : 401 });
}
