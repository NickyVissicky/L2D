import { NextResponse } from "next/server";
import { locatePost } from "@/lib/forum";
import { requestOrigin } from "@/lib/origin";

export const dynamic = "force-dynamic";

/**
 * Stable post resolver: GET /p/:id -> 307 to the thread page and anchor that
 * contains post :id. Page is computed from the same (created_at, id) ordering
 * the thread renders with, so the link keeps working as the thread grows.
 *
 * The redirect target is built from the request's Host header (requestOrigin),
 * NOT from request.url — request.url resolves to localhost, which is a
 * different cookie origin than 127.0.0.1 and would lose the CSRF cookie on
 * the subsequent reply.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) {
    return new NextResponse("Not a post id", { status: 404 });
  }

  const location = await locatePost(Number(id));
  if (!location) {
    return new NextResponse("Post not found", { status: 404 });
  }

  const target = new URL(
    `/c/clans-and-guilds/t/${location.slug}`,
    requestOrigin(request),
  );
  target.searchParams.set("page", String(location.page));
  target.hash = `p-${location.postId}`;
  return NextResponse.redirect(target, 307);
}
