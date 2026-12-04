import { NextResponse } from "next/server";
import { getThreadBySlug } from "@/lib/forum";
import { replyHref } from "@/lib/forum-links";
import { requestOrigin } from "@/lib/origin";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const thread = await getThreadBySlug(slug);
  if (thread?.openingPostId == null) {
    return new NextResponse("Thread not found", { status: 404 });
  }
  const error = new URL(request.url).searchParams.get("error") ?? undefined;
  return NextResponse.redirect(new URL(replyHref(thread.openingPostId, error), requestOrigin(request)), 307);
}
