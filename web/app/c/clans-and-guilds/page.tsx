import { listThreads } from "@/lib/forum";
import { formatArchiveTimestamp } from "@/lib/format";
import { threadHref } from "@/lib/forum-links";

export const dynamic = "force-dynamic";

export const metadata = { title: "Clans & Guilds — Project L2D" };

export default async function BoardPage() {
  const threads = await listThreads();

  return (
    <>

      {/* Board header bar: forum title + new-topic button */}
      <table className="thread-toolbar" cellPadding={0} width="100%">
        <tbody>
          <tr>
            <td align="left" valign="bottom">
              <span className="forumName">Clans &amp; Guilds</span>
            </td>
            <td align="right" valign="bottom">
              {/* No new-topic composer in this slice yet — image shown, not a dead link. */}
              <img src="/img/newtopic.gif" alt="New Topic" className="newpost" />
            </td>
          </tr>
        </tbody>
      </table>

      <table className="tableBorder" cellSpacing={1} cellPadding={0} border={0} width="100%">
        <tbody>
          <tr>
            <th className="tableHeaderText" align="left" style={{ width: "55%", height: 25 }}>
              &nbsp;Topic
            </th>
            <th className="tableHeaderText" align="left" style={{ width: 100 }}>
              &nbsp;Author
            </th>
            <th className="tableHeaderText" align="center" style={{ width: 70 }}>
              Replies
            </th>
            <th className="tableHeaderText" align="left">
              &nbsp;Last Post
            </th>
          </tr>

          {threads.map((thread, index) => {
            const rowClass = index % 2 ? "forumAlternate" : "forumRow";
            const popular = thread.replyCount >= 10;
            return (
              <tr key={thread.id} className={index % 2 ? "forumAlternateRow" : "forumRowRow"}>
                <td className={rowClass}>
                  <a className="forumTitle" href={threadHref(thread.openingPostId)}>
                    <img
                      src={`/img/${popular ? "topic-popular.gif" : "topic_notread.gif"}`}
                      alt={popular ? "Popular topic" : "Unread topic"}
                      className="topic-icon"
                    />{" "}
                    {thread.title}
                  </a>
                  {thread.l2d != null && (
                    <span className="normalTextSmaller l2d-board"> · L2D {thread.l2d}</span>
                  )}
                </td>
                <td className={`${rowClass} normalTextSmallBold`}>{thread.author}</td>
                <td className={`${rowClass} normalTextSmall stat`}>{thread.replyCount}</td>
                <td className={`${rowClass} normalTextSmaller`}>
                  {formatArchiveTimestamp(thread.lastAt)}
                  <span className="last-by">
                    <br />
                    by <strong>{thread.lastAuthor}</strong>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
