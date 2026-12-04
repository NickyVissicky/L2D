import { NextResponse } from "next/server";
import { addReply, getThreadBySlug } from "@/lib/forum";
import { MAX_MESSAGE_LENGTH } from "@/lib/reply";
import { CSRF_COOKIE, CSRF_FIELD } from "@/lib/csrf";
import { requestOrigin } from "@/lib/origin";
import { SlidingWindowRateLimiter } from "@/lib/rate-limit";
import { SESSION_COOKIE, authorFromUser, resolveAuthor } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * CSRF / cross-site forgery defence.
 *
 * 1. Same-site check: browsers send `sec-fetch-site` on this kind of form
 *    POST; `cross-site` means the request did not originate from our own
 *    page. When the header is absent (older clients/curl), fall back to the
 *    Origin header; if that is also absent we reject, because a same-site
 *    browser form POST always carries at least one of them in modern engines.
 * 2. Double-submit token (lib/csrf.ts): the reply page embeds the cookie
 *    value (minted by middleware) as a hidden `csrf` field. The server
 *    requires both and requires them to match. A cross-site page cannot read
 *    the cookie and cannot predict the token.
 */

function isSameSite(request: Request): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite) return secFetchSite !== "cross-site";
  const origin = request.headers.get("origin");
  if (origin) return origin === requestOrigin(request);
  return false; // no signal at all: reject rather than allow
}

/** Read a cookie value from the request's Cookie header ("" when absent). */
function cookieValue(request: Request, name: string): string {
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : "";
}

function csrfMatches(request: Request, form: FormData): boolean {
  const cookieValue_ = cookieValue(request, CSRF_COOKIE);
  const formValue = String(form.get(CSRF_FIELD) ?? "");
  return cookieValue_.length > 0 && formValue === cookieValue_;
}

/**
 * Per-identity rate limit: sliding window keyed by client IP (no sessions
 * exist yet; when auth lands the key becomes the user id). 5 replies per 30
 * seconds per identity. In-memory and deliberately small — a local demo
 * slice, not a CDN. The limiter is a pure module (lib/rate-limit.ts) so its
 * per-identity isolation is unit-tested without polluting the demo DB.
 */
const rateLimiter = new SlidingWindowRateLimiter(5, 30_000);

function rateLimited(ip: string): boolean {
  return rateLimiter.isLimited(ip);
}

function clientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "local"
  );
}

/**
 * Native form POST endpoint (no client JS required).
 *
 * A 303 sends the browser to /p/:id, and the resolver then issues a real HTTP
 * redirect to the canonical thread page + anchor. That keeps the address bar
 * and the :target scroll correct even when the new post starts a new page.
 *
 * Identity is resolved here, never read from the form: the route decides the
 * author (local demo identity today, an OAuth session later) and passes it to
 * the pure data layer. Any author fields a client sends are ignored.
 */
export async function POST(request: Request) {
  const form = await request.formData();
  const slug = String(form.get("slug") ?? "").trim();
  const body = String(form.get("message") ?? "").trim();
  const origin = requestOrigin(request);
  const replyPath = slug
    ? `/c/clans-and-guilds/t/${encodeURIComponent(slug)}/reply`
    : "/c/clans-and-guilds";

  const fail = (code: string) =>
    NextResponse.redirect(new URL(`${replyPath}?error=${code}`, origin), 303);

  // Write-path gates (review contract): same-site + CSRF + rate before work.
  if (!isSameSite(request)) return fail("origin");
  if (!csrfMatches(request, form)) return fail("csrf");
  if (rateLimited(clientIp(request))) return fail("rate");

  if (!slug) return fail("missing");
  if (!body) return fail("empty");
  if (body.length > MAX_MESSAGE_LENGTH) return fail("long");

  const thread = await getThreadBySlug(slug);
  if (!thread) return fail("thread");

  // FAIL-CLOSED (blocking gate): no valid session → 401, write nothing. There
  // is deliberately NO demo fallback; an auth failure must not impersonate.
  const sessionId = cookieValue(request, SESSION_COOKIE);
  const user = await resolveAuthor(sessionId);
  if (!user) {
    return NextResponse.redirect(
      new URL(`${replyPath}?error=auth`, origin),
      303,
    );
  }

  const postId = await addReply(thread.id, body, authorFromUser(user));

  return NextResponse.redirect(new URL(`/p/${postId}`, origin), 303);
}
