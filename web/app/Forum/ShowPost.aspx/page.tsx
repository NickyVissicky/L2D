import { notFound } from "next/navigation";
import {
  PAGE_SIZE,
  countPosts,
  getThreadBySlug,
  listPosts,
  locatePost,
} from "@/lib/forum";
import { parsePostId, replyHref, threadHref } from "@/lib/forum-links";
import { cache } from "react";
import { ScrollToPost } from "./scroll-to-post";
import { formatArchiveTimestamp } from "@/lib/format";
import { authorMeta } from "@/lib/roster";
import { postMedia } from "@/lib/media";
import { listTowerAd } from "@/lib/ads";
import { getRobloxProfile } from "@/lib/roblox-profile";
import { currentViewer } from "@/lib/viewer";
import { LiveAvatar } from "./live-avatar";

export const dynamic = "force-dynamic";

type Search = { PostID?: string | string[]; page?: string };
const resolvePost = cache(locatePost);
// Offline markers recorded in the 2012 capture, not live presence.
const archivedOffline = new Set([
  75633748, 75634212, 75647320, 75648156, 75649615, 75653278, 75662027,
  75663285, 75664429, 75664522, 75664972, 75665402, 75677032,
]);

function parsePage(raw: string | undefined, totalPages: number): number {
  const parsed = Number.parseInt(raw ?? "1", 10);
  if (!Number.isFinite(parsed)) return 1;
  return Math.min(Math.max(1, parsed), totalPages);
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const id = parsePostId((await searchParams).PostID);
  const post = id === null ? null : await resolvePost(id);
  return { title: post ? `${post.title} — Project L2D` : "Thread — Project L2D" };
}

export default async function ThreadPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const { PostID, page: rawPage } = await searchParams;
  const id = parsePostId(PostID);
  if (id === null) notFound();
  const location = await resolvePost(id);
  if (!location) notFound();
  const thread = await getThreadBySlug(location.slug);
  if (!thread || thread.openingPostId === null) notFound();

  const total = await countPosts(thread.id);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const openingPostId = thread.openingPostId;
  const page = rawPage && location.rank === 1 ? parsePage(rawPage, totalPages) : location.page;
  await currentViewer(); // update this session before reading online indicators
  const posts = await listPosts(thread.id, page);
  const subjects = new Set(posts.flatMap(post => post.account ? [post.account.sub] : []));
  const profiles = new Map(await Promise.all([...subjects].map(async sub => [sub, await getRobloxProfile(sub)] as const)));
  const pageHref = (n: number) => threadHref(openingPostId, n);
  const l2d = thread.l2d;

  // Tower ad: 2012 right-rail (160×600), attached to the table's right edge.
  // The format column keeps tower creative separate from the leaderboard's.
  const towerAd = await listTowerAd();

  return (
    <>
      {location.rank > 1 && <ScrollToPost id={`p-${location.publicPostId}`} />}
      <div className="thread-layout">
        <div className="thread-column">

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
        <colgroup><col className="post-author-column" /><col /></colgroup>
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
                      <a className="linkSmallBold" href={pageHref(Math.max(1, page - 1))}>
                        Previous Page
                      </a>
                      <span className="normalTextSmallBold">&nbsp;::&nbsp;</span>
                      <a
                        className="linkSmallBold"
                        href={pageHref(Math.min(page + 1, totalPages))}
                      >
                        Next Page
                      </a>
                    </td>
                  </tr>
                </tbody>
              </table>
            </td>
          </tr>
          <tr>
            <th className="tableHeaderText" align="left" style={{ height: 25 }}>
              &nbsp;Author
            </th>
            <th className="tableHeaderText" align="left">
              &nbsp;Thread: {thread.title}
            </th>
          </tr>

          {posts.map((post, index) => {
            const number = (page - 1) * PAGE_SIZE + index + 1;
            const archiveId = post.postId;
            const meta = authorMeta(post.author);
            const media = postMedia(archiveId ?? null);
            const profile = post.account ? profiles.get(post.account.sub) : undefined;
            const online = post.account?.online ?? (archiveId !== null && !archivedOffline.has(archiveId));
            const initials = post.initials || post.author.slice(0, 2).toUpperCase();
            const rowClass = index % 2 ? "forumAlternate" : "forumRow";
            return (
              <tr key={post.id} id={`p-${archiveId ?? post.id}`} className={index % 2 ? "forumAlternateRow" : "forumRowRow"}>
                {/* Author column */}
                <td className={`${rowClass} post-author`} valign="top">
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
                            {profile?.avatarSrc ? (
                              <LiveAvatar key={profile.avatarSrc} src={profile.avatarSrc} name={post.author} initials={initials} />
                            ) : media.avatarSrc ? (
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
                                {initials}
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
                            <b>Joined:</b> {post.account ? profile?.joined ?? "—" : meta.joined}
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <span className="normalTextSmaller">
                            <b>Total Posts: </b>
                            {post.account?.totalPosts ?? meta.totalPosts}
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
                            {number === 1 ? thread.title : `Re: ${thread.title}`}
                          </span>
                          {archiveId !== null && archiveId !== post.id && (
                            <span id={`p-${post.id}`} aria-hidden="true" />
                          )}
                          <br />
                          <span className="normalTextSmaller"> Posted: </span>
                          <a className="normalTextSmaller post-id-link"
                            href={threadHref(archiveId ?? post.id)}
                            title={`Post ID: ${archiveId ?? post.id}`}
                          >
                            {formatArchiveTimestamp(post.createdAt)}
                          </a>
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={2}>
                          <span className="normalTextSmall post-text">{post.body}</span>
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={2} className="post-action-spacer"></td>
                      </tr>
                      <tr>
                        <td colSpan={2} className="post-actions">
                          <a href={replyHref(archiveId ?? post.id)}>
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
            <a key={n} className="linkSmallBold" href={pageHref(n)}>
              {n}
            </a>
          ),
        )}
        {page < totalPages && (
          <a className="linkSmallBold" href={pageHref(page + 1)}>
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
