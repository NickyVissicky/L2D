import { getDb } from "./db.ts";

export const PAGE_SIZE = 10;

/**
 * The one and only L2D derivation: last two digits of the thread's OP post
 * ID, rendered as a two-character string. Never derived from the serial —
 * opPostId carries the authentic 2012 archive ID.
 */
export function l2dFromOpPostId(opPostId: number | null): string | null {
  if (opPostId == null) return null;
  return String(opPostId % 100).padStart(2, "0");
}

export type ThreadSummary = {
  id: number;
  openingPostId: number;
  slug: string;
  title: string;
  author: string;
  postCount: number;
  replyCount: number;
  pages: number;
  lastAt: string;
  lastAuthor: string;
  /** Last two digits of the OP post ID, or null for threads with no authentic ID. */
  l2d: string | null;
};

export type ThreadInfo = {
  id: number;
  openingPostId: number | null;
  slug: string;
  title: string;
  opPostId: number | null;
  /** Last two digits of the OP post ID (string so "00"/"02" survive). */
  l2d: string | null;
};

export type Post = {
  id: number;
  body: string;
  author: string;
  clan: string;
  initials: string;
  createdAt: string;
  /** Authentic 2012 archive post ID; null for live/demo posts. */
  postId: number | null;
  account: { sub: string; totalPosts: number; online: boolean } | null;
};

export type PostAuthor = {
  userId: number;
  author: string;
  clan: string;
  initials: string;
};

export type PostLocation = {
  postId: number;
  publicPostId: number;
  threadId: number;
  slug: string;
  title: string;
  page: number;
  rank: number;
};

export async function listThreads(): Promise<ThreadSummary[]> {
  const db = await getDb();
  const result = await db.query<{
    id: number;
    slug: string;
    title: string;
    op_post_id: number | null;
    post_count: number;
    last_at: string;
    last_author: string;
    first_author: string;
    opening_post_id: number;
  }>(`
    select t.id,
           t.slug,
           t.title,
           t.op_post_id,
           count(p.id)::int as post_count,
           max(p.created_at)::text as last_at,
           (array_agg(p.author order by p.created_at desc, p.id desc))[1] as last_author,
           (array_agg(p.author order by p.created_at asc, p.id asc))[1] as first_author,
           (array_agg(coalesce(p.post_id, p.id) order by p.created_at asc, p.id asc))[1] as opening_post_id
      from threads t
      join posts p on p.thread_id = t.id
     group by t.id
     order by max(p.created_at) desc, t.id desc
  `);

  return result.rows.map((row) => {
    const postCount = Number(row.post_count);
    const opPostId = row.op_post_id == null ? null : Number(row.op_post_id);
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      author: row.first_author,
      openingPostId: Number(row.opening_post_id),
      postCount,
      replyCount: Math.max(0, postCount - 1),
      pages: Math.max(1, Math.ceil(postCount / PAGE_SIZE)),
      lastAt: row.last_at,
      lastAuthor: row.last_author,
      l2d: l2dFromOpPostId(opPostId),
    };
  });
}

export async function getThreadBySlug(
  slug: string,
): Promise<ThreadInfo | null> {
  const db = await getDb();
  const result = await db.query<{
    id: number;
    slug: string;
    title: string;
    op_post_id: number | null;
    opening_post_id: number | null;
  }>(`select t.id, t.slug, t.title, t.op_post_id,
             (select coalesce(p.post_id, p.id) from posts p where p.thread_id = t.id
              order by p.created_at, p.id limit 1) as opening_post_id
        from threads t where t.slug = $1`, [
    slug,
  ]);
  const row = result.rows[0];
  if (!row) return null;
  const opPostId = row.op_post_id == null ? null : Number(row.op_post_id);
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    opPostId,
    openingPostId: row.opening_post_id == null ? null : Number(row.opening_post_id),
    l2d: l2dFromOpPostId(opPostId),
  };
}

export async function countPosts(threadId: number): Promise<number> {
  const db = await getDb();
  const result = await db.query<{ count: number }>(
    "select count(*)::int as count from posts where thread_id = $1",
    [threadId],
  );
  return Number(result.rows[0]?.count ?? 0);
}

export async function listPosts(
  threadId: number,
  page: number,
): Promise<Post[]> {
  const db = await getDb();
  const offset = (page - 1) * PAGE_SIZE;
  const result = await db.query<{
    id: number;
    body: string;
    author: string;
    clan: string;
    initials: string;
    created_at: string;
    post_id: number | null;
    sub: string | null;
    total_posts: number;
    online: boolean;
  }>(
    `select p.id, p.body, p.author, p.clan, p.initials,
            p.created_at::text as created_at, p.post_id, u.sub,
            (select count(*)::int from posts q where q.author_user_id = u.id) as total_posts,
            exists (select 1 from sessions s where s.user_id = u.id
                      and s.last_seen_at > now() - interval '5 minutes'
                      and s.idle_expires_at > now() and s.absolute_expires_at > now()) as online
       from posts p left join users u on p.author_user_id = u.id
      where p.thread_id = $1
      order by p.created_at asc, p.id asc
      limit $2 offset $3`,
    [threadId, PAGE_SIZE, offset],
  );
  return result.rows.map((row) => ({
    id: row.id,
    body: row.body,
    author: row.author,
    clan: row.clan,
    initials: row.initials,
    createdAt: row.created_at,
    postId: row.post_id == null ? null : Number(row.post_id),
    account: row.sub === null ? null : { sub: row.sub, totalPosts: row.total_posts, online: row.online },
  }));
}

/**
 * Resolves a post id to the thread page that contains it, counting posts by
 * the same (created_at, id) order the thread renders with. An archive ID
 * takes precedence when a number also exists as a local ID.
 */
export async function locatePost(
  postId: number,
): Promise<PostLocation | null> {
  const db = await getDb();
  const result = await db.query<{
    id: number;
    thread_id: number;
    public_post_id: number;
    slug: string;
    title: string;
    rank: number;
  }>(
    `select p.id,
            coalesce(p.post_id, p.id) as public_post_id,
            p.thread_id,
            t.slug,
            t.title,
            (select count(*)::int
               from posts q
              where q.thread_id = p.thread_id
                and (q.created_at, q.id) <= (p.created_at, p.id)) as rank
       from posts p
       join threads t on t.id = p.thread_id
      where p.post_id = $1 or p.id = $1
      order by (p.post_id = $1) desc nulls last
      limit 1`,
    [postId],
  );
  const row = result.rows[0];
  if (!row) return null;
  const rank = Number(row.rank);
  return {
    postId: row.id,
    publicPostId: Number(row.public_post_id),
    threadId: row.thread_id,
    slug: row.slug,
    title: row.title,
    rank,
    page: Math.max(1, Math.ceil(rank / PAGE_SIZE)),
  };
}

/**
 * Writes are attributed to the author resolved by the caller (the route),
 * never to fields sent by the client. Persist the verified local account ID
 * separately from the historical username snapshot.
 */
export async function addReply(
  threadId: number,
  body: string,
  author: PostAuthor,
): Promise<number> {
  const db = await getDb();
  const result = await db.query<{ id: number }>(
    `insert into posts (thread_id, body, author, clan, initials, author_user_id, created_at)
     values ($1, $2, $3, $4, $5, $6, now())
     returning id`,
    [
      threadId,
      body,
      author.author,
      author.clan,
      author.initials,
      author.userId,
    ],
  );
  return result.rows[0].id;
}
