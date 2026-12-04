import { notFound } from "next/navigation";
import {
  PAGE_SIZE,
  countPosts,
  getThreadBySlug,
  listPosts,
  l2dFromOpPostId,
} from "@/lib/forum";
import { formatArchiveTimestamp } from "@/lib/format";
import { authorMeta } from "@/lib/roster";
import { postMedia } from "@/lib/media";
import { listTowerAd } from "@/lib/ads";

export const dynamic = "force-dynamic";

type Params = { slug: string };
type Search = { page?: string };

function parsePage(raw: string | undefined, totalPages: number): number {
  const parsed = Number.parseInt(raw ?? "1", 10);
  if (!Number.isFinite(parsed)) return 1;
  return Math.min(Math.max(1, parsed), totalPages);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}) {
  const { slug } = await params;
  const thread = await getThreadBySlug(slug);
  return { title: thread ? `${thread.title} — Project L2D` : "Thread — Project L2D" };
}

export default async function ThreadPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<Search>;
}) {
  const { slug } = await params;
  const { page: rawPage } = await searchParams;
  const thread = await getThreadBySlug(slug);
  if (!thread) notFound();

  const total = await countPosts(thread.id);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = parsePage(rawPage, totalPages);
  const posts = await listPosts(thread.id, page);
  const base = `/c/clans-and-guilds/t/${thread.slug}`;
  const l2d = l2dFromOpPostId(thread.opPostId);

  // Tower ad: 2012 right-rail (160×600), attached to the table's right edge.
  // The format column keeps tower creative separate from the leaderboard's.
  const towerAd = await listTowerAd();

  return (
    <>
      {/* Centre column + 2012 right-rail tower. The breadcrumb and toolbar sit
          INSIDE the centre column, so they end at the post table's right edge
          (1687.5 in the capture) instead of running out under the ad rail. */}
      <div className="thread-layout">
        <div className="thread-column">
      {/* 2012 breadcrumb: ROBLOX Forum > Club Houses > Clans & Guilds > thread */}
      <table className="whereami" width="100%" cellPadding={0} cellSpacing={0}>
        <tbody>
          <tr>
            <td align="left">
              <a className="linkMenuSink" href="/">
                ROBLOX Forum
              </a>
              <span className="normalTextSmallBold">&nbsp;&gt;</span>
              <a className="linkMenuSink" href="/c/clans-and-guilds">
                Club Houses
              </a>
              <span className="normalTextSmallBold">&nbsp;&gt;</span>
              <a className="linkMenuSink" href="/c/clans-and-guilds">
                Clans &amp; Guilds
              </a>
              <span className="normalTextSmallBold">&nbsp;&gt;</span>
              <span className="normalTextSmallBold" aria-current="page">
                {thread.title}
              </span>
            </td>
          </tr>
        </tbody>
      </table>

      {/* Toolbar: display mode + sort + prev/next thread */}
      <table cellPadding={0} width="100%" className="thread-toolbar">
        <tbody>
          <tr>
            <td align="left" valign="bottom">
              <span className="normalTextSmallBold"></span>
            </td>
            <td align="right" valign="bottom">
              <span className="normalTextSmallBold">Display using: </span>
              <select defaultValue="Flat">
                <option value="Flat">Flat View</option>
                <option value="Threaded">Threaded View</option>
              </select>
              <select defaultValue="0">
                <option value="0">Oldest to newest</option>
                <option value="1">Newest to oldest</option>
              </select>
            </td>
          </tr>
        </tbody>
      </table>

          <table className="tableBorder" cellSpacing={1} cellPadding={0} border={0} width="100%">
        <tbody>
          {/* header: prev/next + thread title */}
          <tr>
            <td className="forumHeaderBackgroundAlternate" colSpan={2} style={{ height: 20 }}>
              <table cellSpacing={0} cellPadding={0} border={0} width="100%">
                <tbody>
                  <tr>
                    <td align="left" className="normalTextSmallBold">
                      {l2d != null && (
                        <span className="l2d-flag" title={`OP post ${thread.opPostId} — last two digits`}>
                          L2D {l2d}
                        </span>
                      )}
                    </td>
                    <td align="right">
                      <a className="linkSmallBold" href={page > 1 ? `${base}?page=${page - 1}` : base}>
                        Previous Thread
                      </a>
                      <span className="normalTextSmallBold">&nbsp;::&nbsp;</span>
                      <a
                        className="linkSmallBold"
                        href={page < totalPages ? `${base}?page=${page + 1}` : `${base}?page=${totalPages}`}
                      >
                        Next Thread
                      </a>
                    </td>
                  </tr>
                </tbody>
              </table>
            </td>
          </tr>
          <tr>
            <th className="tableHeaderText" align="left" style={{ width: 100, height: 25 }}>
              &nbsp;Author
            </th>
            <th className="tableHeaderText" align="left" style={{ width: "85%" }}>
              &nbsp;Thread: {thread.title}
            </th>
          </tr>

          {posts.map((post, index) => {
            const number = (page - 1) * PAGE_SIZE + index + 1;
            const archiveId = post.postId;
            const meta = authorMeta(post.author);
            const media = postMedia(archiveId ?? null);
            const online = true; // archived posters render as online in the capture
            const rowClass = index % 2 ? "forumAlternate" : "forumRow";
            return (
              <tr key={post.id} className={index % 2 ? "forumAlternateRow" : "forumRowRow"}>
                {/* Author column */}
                <td className={rowClass} valign="top" style={{ width: 150, whiteSpace: "nowrap" }}>
                  <table border={0} className="author-cell">
                    <tbody>
                      <tr>
                        <td>
                          <img
                            src={`/img/${online ? "user_IsOnline.gif" : "user_IsOffline.gif"}`}
                            alt={`${post.author} is ${online ? "online" : "not online"}.`}
                            style={{ border: 0 }}
                          />{" "}
                          {/* Plain-text name — no profile link (would 404 in this slice). */}
                          <span className="normalTextSmallBold userOnlineLinkBold">{post.author}</span>
                          <br />
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <div className="avatar-link" style={{ width: 100, height: 100, position: "relative" }}>
                            {media.avatarSrc ? (
                              <img
                                src={media.avatarSrc}
                                alt={`${post.author}'s avatar`}
                                className="avatar-img"
                                width={100}
                                height={100}
                              />
                            ) : (
                              // Honest placeholder: no invented avatar for posts
                              // whose capture had no recoverable image.
                              <span className="avatar-box" aria-hidden="true">
                                {post.initials || post.author.slice(0, 2).toUpperCase()}
                              </span>
                            )}
                            {media.overlaySrc ? (
                              <img
                                src={media.overlaySrc}
                                alt="Builders Club"
                                className="bc-overlay-img"
                                aria-hidden="true"
                              />
                            ) : null}
                          </div>
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <span className="normalTextSmaller">
                            <b>Joined:</b> {meta.joined}
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <span className="normalTextSmaller">
                            <b>Total Posts: </b>
                            {meta.totalPosts}
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </td>
                {/* Thread column: inner fixed-layout table (2012 geometry) */}
                <td className={rowClass} valign="top">
                  <table cellSpacing={0} cellPadding={3} border={0} className="post-body">
                    <tbody>
                      <tr>
                        <td className="forumRowHighlight" colSpan={2}>
                          <span className="normalTextSmallBold">
                            {index === 0 ? thread.title : `Re: ${thread.title}`}
                          </span>
                          <a
                            id={archiveId != null ? `p-${archiveId}` : `p-${post.id}`}
                            className="post-anchor"
                            aria-label={`Post ${number}`}
                          ></a>
                          <br />
                          <span className="normalTextSmaller"> Posted: </span>
                          <span className="normalTextSmaller">
                            {formatArchiveTimestamp(post.createdAt)}
                          </span>
                          {/* Post ID, 2012-faithful: the same URL shape the real
                              forums used (ShowPost.aspx?PostID=<id>), so the ID —
                              and thus L2D's last-two-digits — live in the URL.
                              Kept on the "Posted:" line: the capture's header bar
                              is two lines tall (31px), and a third line pushed
                              every reply boundary ~14px down. */}
                          <span className="normalTextSmaller">&nbsp;&nbsp;</span>
                          <a
                            className="normalTextSmallerBold post-id-link"
                            href={`/Forum/ShowPost.aspx?PostID=${archiveId ?? post.id}`}
                            title="Linked post URL"
                          >
                            Post ID: {archiveId ?? post.id}
                          </a>
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={2}>
                          <span className="normalTextSmall post-text">{post.body}</span>
                        </td>
                      </tr>
                      <tr>
                        {/* colSpan={2}: the separator must span BOTH columns — a lone
                            first-column td renders a 275px-wide 21px blue bar (the
                            stray band), not a full-width 2px separator. */}
                        <td
                          colSpan={2}
                          style={{ height: 2, padding: 0, lineHeight: 0, fontSize: 0 }}
                          className="flatViewSpacing"
                        ></td>
                      </tr>
                      <tr>
                        <td colSpan={2} className="post-actions">
                          <a href={`${base}/reply`}>
                            <img src="/img/newpost.gif" alt="Post Reply" className="newpost" />
                          </a>{" "}
                          {/* No moderation system in this slice — plain text, not a dead link. */}
                          <span className="linkSmallBold">Report Abuse</span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Pagination: Page X of N — Goto to page: … */}
      <div className="pager">
        <span className="normalTextSmall">
          Page {page} of {totalPages} — Goto to page:{" "}
        </span>
        {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) =>
          n === page ? (
            <span className="current" key={n} aria-current="page">
              {n}
            </span>
          ) : (
            <a key={n} className="linkSmallBold" href={`${base}?page=${n}`}>
              {n}
            </a>
          ),
        )}
        {page < totalPages && (
          <a className="linkSmallBold" href={`${base}?page=${page + 1}`}>
            Next&nbsp;
          </a>
        )}
      </div>
        </div>
        {/* 2012 right-rail tower ad (160×600), flush against the table edge */}
        <aside className="thread-tower" aria-label="Advertisement">
          {towerAd ? (
            <a href={towerAd.targetUrl} title={towerAd.title}>
              <img
                src={towerAd.imageSrc}
                alt={towerAd.title}
                width={160}
                height={600}
              />
            </a>
          ) : (
            <span className="tower-placeholder" aria-hidden="true">
              Ad
            </span>
          )}
        </aside>
      </div>
    </>
  );
}
