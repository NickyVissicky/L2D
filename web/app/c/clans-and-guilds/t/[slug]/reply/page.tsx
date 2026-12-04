import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { PAGE_SIZE, countPosts, getThreadBySlug } from "@/lib/forum";
import { MAX_MESSAGE_LENGTH } from "@/lib/reply";
import { CSRF_COOKIE, CSRF_FIELD } from "@/lib/csrf";
import { SESSION_COOKIE, resolveAuthor } from "@/lib/auth";

export const dynamic = "force-dynamic";

type Params = { slug: string };
type Search = { error?: string };

const ERRORS: Record<string, string> = {
  missing: "This reply is not attached to a thread.",
  empty: "Enter a message before posting.",
  long: `Keep the message under ${MAX_MESSAGE_LENGTH} characters.`,
  thread: "That thread no longer exists.",
  origin: "The request did not come from this site.",
  csrf: "The security token was missing or did not match. Reload and try again.",
  rate: "Too many replies in a short time. Wait a moment and try again.",
  auth: "You need to sign in with your Roblox account to post.",
};

export async function generateMetadata() {
  return { title: "Reply — Project L2D" };
}

export default async function ReplyPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<Search>;
}) {
  const { slug } = await params;
  const { error: errorCode } = await searchParams;
  const thread = await getThreadBySlug(slug);
  if (!thread) notFound();

  // CSRF double-submit token: middleware mints the cookie on this page GET;
  // we embed the same value as a hidden field. The POST handler requires
  // cookie == field.
  const csrf = (await cookies()).get(CSRF_COOKIE)?.value ?? "";

  const error = ERRORS[errorCode ?? ""] ?? null;
  const total = await countPosts(thread.id);
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const base = `/c/clans-and-guilds/t/${thread.slug}`;
  const cancelHref = lastPage > 1 ? `${base}?page=${lastPage}` : base;

  // The current session user, if any. Posting requires a valid session
  // (fail-closed in the route); the form reflects who they are.
  const cookieStore = await cookies();
  const user = await resolveAuthor(cookieStore.get(SESSION_COOKIE)?.value ?? null);

  return (
    <>
      <nav className="crumbs" aria-label="Breadcrumb">
        <a href="/">Forums</a>
        <span aria-hidden="true">›</span>
        <a href="/c/clans-and-guilds">Clans &amp; Guilds</a>
        <span aria-hidden="true">›</span>
        <a href={base}>{thread.title}</a>
        <span aria-hidden="true">›</span>
        <span aria-current="page">Reply</span>
      </nav>
      <div className="thread-head">
        <h1>Reply to thread</h1>
      </div>
      <form className="panel" method="post" action="/api/reply">
        <h2 className="bar">Post a Reply</h2>
        <div className="form-body">
          <p>
            {user ? (
              <>
                Replying as <strong>{user.username}</strong>
                <span className="sub">(connected Roblox account)</span>
              </>
            ) : (
              <>
                <strong>Sign in required</strong>
                <span className="sub">
                  Connect your Roblox account to post. Your reply will not be
                  submitted without a session.
                </span>
              </>
            )}
          </p>
          <input type="hidden" name="slug" value={thread.slug} />
          <input type="hidden" name={CSRF_FIELD} value={csrf} />
          <label htmlFor="message">Message</label>
          <textarea
            id="message"
            name="message"
            required
            maxLength={MAX_MESSAGE_LENGTH}
            aria-describedby="form-error"
          />
          <p id="form-error" role="alert" hidden={!error}>
            {error}
          </p>
          <div className="actions">
            <button className="button" type="submit">
              Post Reply
            </button>
            <a href={cancelHref}>Cancel</a>
          </div>
        </div>
      </form>
    </>
  );
}
