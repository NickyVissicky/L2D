import { NextResponse } from "next/server";
import { locatePost } from "@/lib/forum";
import { requestOrigin } from "@/lib/origin";

export const dynamic = "force-dynamic";

/**
 * Faithful 2012 post URL: /Forum/ShowPost.aspx?PostID=<id>
 *
 * Mirrors the 2012 Roblox forums' per-post URL exactly — the post ID is in
 * the URL query (this is where L2D — the last 2 digits of the real library
 * ID — is visible). Resolves via the same locatePost the /p/:id short link
 * uses, then 307s to the thread page + #p-:id anchor so the address bar lands
 * on the canonical thread view with the post in focus.
 *
 * The redirect target is built from requestOrigin (Host header), not
 * request.url — identical cookie-origin/CSRF discipline as /p/:id.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const raw = url.searchParams.get("PostID");
  if (!raw || !/^\d{1,9}$/.test(raw)) {
    return new NextResponse("Not a post id", { status: 404 });
  }

  const location = await locatePost(Number(raw));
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