export function parsePostId(value: unknown): number | null {
  return typeof value === "string" && /^[1-9]\d{0,8}$/.test(value)
    ? Number(value)
    : null;
}

export function threadHref(postId: number, page = 1): string {
  return `/Forum/ShowPost.aspx?${page > 1 ? `page=${page}&` : ""}PostID=${postId}`;
}

export function replyHref(postId: number, error?: string): string {
  return `/Forum/AddPost.aspx?${error ? `error=${encodeURIComponent(error)}&` : ""}PostID=${postId}`;
}
