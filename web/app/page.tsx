import { listThreads } from "@/lib/forum";
import { formatTimestamp, isoAttribute } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ForumsPage() {
  const threads = await listThreads();
  const latest = threads[0];

  return (
    <>
      <h1>Forums</h1>
      <p className="lede">Browse the forum directory.</p>
      <section className="panel" aria-labelledby="club-houses">
        <h2 className="bar" id="club-houses">
          Club Houses
        </h2>
        <table className="directory">
          <thead>
            <tr>
              <th scope="col">Forum</th>
              <th scope="col">Last Post</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <a href="/c/clans-and-guilds">Clans &amp; Guilds</a>
                <span className="sub">
                  Discuss clans, find opponents, and arrange scrimmages.
                </span>
              </td>
              <td>
                {latest ? (
                  <>
                    <time dateTime={isoAttribute(latest.lastAt)}>
                      {formatTimestamp(latest.lastAt)}
                    </time>
                    <span className="sub">
                      by <strong>{latest.lastAuthor}</strong>
                    </span>
                  </>
                ) : (
                  <span className="sub">No posts yet</span>
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </>
  );
}
