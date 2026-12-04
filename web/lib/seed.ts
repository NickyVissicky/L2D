import { readFileSync } from "node:fs";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";

type SeedPost = {
  author: string;
  clan: string;
  initials: string;
  body: string;
  at: string;
  /** Authentic 2012 archive post ID; null for fictional demo posts. */
  postId?: number | null;
};

type SeedThread = {
  slug: string;
  title: string;
  /** Authentic 2012 OP post ID; L2D derives from this, never the serial. */
  opPostId?: number | null;
  posts: SeedPost[];
};

/** Parse "15 Aug 2012 12:53 AM" (archive format) into an ISO timestamp. */
function parseArchiveTime(text: string): string {
  const m = text.match(
    /^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})\s+(\d{1,2}):(\d{2})\s+([AP])M$/,
  );
  if (!m) throw new Error(`cannot parse archive time: ${text}`);
  const [, day, mon, year, hour, min, ap] = m;
  const MONTHS: Record<string, number> = {
    Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
    Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11,
  };
  let h = Number(hour) % 12;
  if (ap === "P") h += 12;
  // Archive timestamps are US Eastern (UTC-4 in summer 2012 = EDT).
  return new Date(
    Date.UTC(Number(year), MONTHS[mon], Number(day), h, Number(min)) + 4 * 3600 * 1000,
  ).toISOString();
}

/** The real 2012 BST thread, parsed from the Wayback capture. */
function archiveThread(): SeedThread {
  const data = JSON.parse(
    readFileSync(path.join(process.cwd(), "lib", "archive-seed.json"), "utf8"),
  ) as {
    threadTitle: string;
    posts: { id: string; author: string; title: string; posted: string; body: string }[];
  };
  const posts: SeedPost[] = data.posts.map((p, index) => ({
    author: p.author,
    clan: index === 0 ? "Roblox Infantry Unit" : "",
    initials: index === 0 ? "RIU" : "",
    body: p.body,
    at: parseArchiveTime(p.posted),
    postId: Number(p.id),
  }));
  return {
    slug: "roblox-infantry-unit-bst-heads-up",
    title: data.threadTitle,
    opPostId: Number(data.posts[0].id),
    posts,
  };
}

// Deterministic seed. Times are fixed so the board order and the pagination
// boundary are reproducible on every fresh database. The two fictional demo
// threads use REAL archive post IDs as their op_post_id (75633715 / 75649615
// both exist in the 2012 capture and both derive L2D "15"), so the colliding
// "same L2D, different threads" behaviour is demonstrable with primary-source
// numbers rather than invented ones.
const SEED: SeedThread[] = [
  archiveThread(),
  {
    slug: "saturday-scrimmage",
    title: "Saturday scrimmage — looking for an opponent",
    opPostId: 75633715,
    posts: [
      {
        author: "PineCaptain",
        clan: "Pine Ridge",
        initials: "PR",
        at: "2013-07-24T19:10:00Z",
        body:
          "Pine Ridge is looking for a clan for a friendly 5v5 scrimmage this Saturday at 7 PM Eastern. Two rounds, then swap sides.\n\nIf you have five ready, reply with your clan name and let us know if that time works.",
      },
      {
        author: "RushRiver",
        clan: "Rush River",
        initials: "RR",
        at: "2013-07-24T19:11:00Z",
        body: "Rush River can field five. Saturday at 7 works for us — do you want to pick the first map or should we?",
      },
      {
        author: "SummitScout",
        clan: "Summit Guard",
        initials: "SG",
        at: "2013-07-24T19:13:00Z",
        body: "Summit Guard is interested but we are short one until Friday. Put us down as a maybe.",
      },
      {
        author: "PineCaptain",
        clan: "Pine Ridge",
        initials: "PR",
        at: "2013-07-24T19:14:00Z",
        body: "Rush River, you can pick the first map. Summit Guard, let us know Friday and we will hold the slot.",
      },
      {
        author: "IronGrove",
        clan: "Iron Grove",
        initials: "IG",
        at: "2013-07-24T19:15:00Z",
        body: "Iron Grove would take the slot if Summit Guard cannot make it. Same time, same rules.",
      },
      {
        author: "EmberFen",
        clan: "Ember Fen",
        initials: "EF",
        at: "2013-07-24T19:17:00Z",
        body: "Good to see scrimmages being organised again. Ember Fen will be watching for the result.",
      },
      {
        author: "RushRiver",
        clan: "Rush River",
        initials: "RR",
        at: "2013-07-24T19:18:00Z",
        body: "First map will be the usual rotation opener. We will post our roster Friday evening.",
      },
      {
        author: "PineCaptain",
        clan: "Pine Ridge",
        initials: "PR",
        at: "2013-07-24T19:19:00Z",
        body: "Perfect. Roster deadline Friday at 6 PM Eastern, then we lock it in.",
      },
      {
        author: "SummitScout",
        clan: "Summit Guard",
        initials: "SG",
        at: "2013-07-24T19:21:00Z",
        body: "Update: our fifth is confirmed. Summit Guard is in if the slot is still open.",
      },
      {
        author: "IronGrove",
        clan: "Iron Grove",
        initials: "IG",
        at: "2013-07-24T19:22:00Z",
        body: "Then we will take the next one. Good luck to both clans.",
      },
    ],
  },
  {
    slug: "wednesday-practice-recap",
    title: "Wednesday practice recap",
    opPostId: 75649615,
    posts: [
      {
        author: "SummitScout",
        clan: "Summit Guard",
        initials: "SG",
        at: "2013-07-24T19:26:00Z",
        body:
          "Thanks to everyone who showed up for practice. We’ll keep the same map rotation next week.",
      },
      {
        author: "PineCaptain",
        clan: "Pine Ridge",
        initials: "PR",
        at: "2013-07-24T19:30:00Z",
        body: "Good session. The new callouts on the second map made a difference.",
      },
      {
        author: "RushRiver",
        clan: "Rush River",
        initials: "RR",
        at: "2013-07-24T19:31:00Z",
        body: "Agreed — same rotation next week works for us.",
      },
    ],
  },
];

/** Seeds only when the threads table is empty; safe to call on every boot. */
export async function seedIfEmpty(db: PGlite): Promise<void> {
  const result = await db.query<{ count: number }>(
    "select count(*)::int as count from threads",
  );
  if ((result.rows[0]?.count ?? 0) > 0) return;

  for (const thread of SEED) {
    await db.query(
      `insert into threads (slug, title, created_at, op_post_id)
       values ($1, $2, $3, $4)`,
      [thread.slug, thread.title, thread.posts[0].at, thread.opPostId ?? null],
    );
    const row = await db.query<{ id: number }>(
      "select id from threads where slug = $1",
      [thread.slug],
    );
    const threadId = row.rows[0].id;
    for (const post of thread.posts) {
      await db.query(
        `insert into posts (thread_id, body, author, clan, initials, created_at, post_id)
         values ($1, $2, $3, $4, $5, $6, $7)`,
        [
          threadId,
          post.body,
          post.author,
          post.clan,
          post.initials,
          post.at,
          post.postId ?? null,
        ],
      );
    }
  }
}
