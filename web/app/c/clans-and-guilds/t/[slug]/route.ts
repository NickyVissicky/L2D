import { NextResponse } from "next/server";
import { getThreadBySlug } from "@/lib/forum";
import { threadHref } from "@/lib/forum-links";
import { requestOrigin } from "@/lib/origin";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const thread = await getThreadBySlug(slug);
  if (thread?.openingPostId == null) {
    return new NextResponse("Thread not found", { status: 404 });
  }
  const page = Number.parseInt(new URL(request.url).searchParams.get("page") ?? "1", 10);
  return NextResponse.redirect(new URL(threadHref(thread.openingPostId, page), requestOrigin(request)), 307);
}
