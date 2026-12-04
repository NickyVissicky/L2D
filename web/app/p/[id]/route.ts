import { NextResponse } from "next/server";
import { locatePost } from "@/lib/forum";
import { requestOrigin } from "@/lib/origin";
import { parsePostId, threadHref } from "@/lib/forum-links";

export const dynamic = "force-dynamic";

/**
 * Preserve old short links while using the public PostID in the address bar.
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
  const postId = parsePostId(id);
  if (postId === null) {
    return new NextResponse("Not a post id", { status: 404 });
  }

  const location = await locatePost(postId);
  if (!location) {
    return new NextResponse("Post not found", { status: 404 });
  }

  const target = new URL(threadHref(location.publicPostId), requestOrigin(request));
  return NextResponse.redirect(target, 307);
}
