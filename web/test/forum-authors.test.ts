import "./_pglite-setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { getDb } from "../lib/db.ts";
import { SCHEMA_SQL } from "../lib/schema.ts";
import { authorFromUser, createSession, deleteSession, resolveAuthor } from "../lib/auth.ts";
import { addReply, getThreadBySlug, listPosts } from "../lib/forum.ts";

test("legacy authenticated replies and new replies share an account count across names and threads", async () => {
  const db = await getDb();
  const thread = (await getThreadBySlug("wednesday-practice-recap"))!;
  const other = (await getThreadBySlug("saturday-scrimmage"))!;
  // Simulate a database from before author IDs were stored on posts.
  await db.exec("alter table posts drop column author_user_id");
  const user = (await db.query<{id: number}>("insert into users (username, sub) values ('Example', '123') returning id")).rows[0];
  await db.query("insert into posts (thread_id, body, author, clan, initials, created_at) values ($1, 'legacy', 'Example', '', '', now())", [thread.id]);
  await db.query("insert into posts (thread_id, body, author, clan, initials, created_at) values ($1, 'older', 'Example', '', '', '2013-01-01')", [thread.id]);
  await db.exec(SCHEMA_SQL);
  await db.query("update users set username = 'Renamed' where id = $1", [user.id]);
  const sid = await createSession(user.id);
  const author = (await resolveAuthor(sid))!;
  await addReply(other.id, "another thread", authorFromUser(author));
  const posts = await listPosts(thread.id, 1);
  const legacy = posts.find(p => p.body === "legacy")!;
  assert.deepEqual(legacy.account, { sub: "123", totalPosts: 2, online: true });
  assert.equal(posts.find(p => p.body === "older")?.account, null);
  await db.query("update sessions set last_seen_at = now() - interval '6 minutes' where id = $1", [sid]);
  assert.equal((await listPosts(thread.id, 1)).find(p => p.body === "legacy")?.account?.online, false);
  await resolveAuthor(sid);
  assert.equal((await listPosts(thread.id, 1)).find(p => p.body === "legacy")?.account?.online, true);
  await deleteSession(sid);
  assert.equal((await listPosts(thread.id, 1)).find(p => p.body === "legacy")?.account?.online, false);
  assert.equal(await resolveAuthor(sid), null);
});
