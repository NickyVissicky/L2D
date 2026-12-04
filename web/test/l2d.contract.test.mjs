/**
 * Project L2D — reviewer contract tests (owner: cobra-bubbles)
 *
 * These encode the acceptance criteria agreed in the build thread *before* the
 * implementation lands. Some of them are expected to be RED until the schema
 * fix + op_post_id seeding are committed; a red test here is a named gate, not
 * a surprise.
 *
 * Run:  node --test test/
 * No new dependencies: node:test + the PGlite already in package.json.
 */

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const SEED = JSON.parse(
  readFileSync(new URL("../lib/archive-seed.json", import.meta.url), "utf8"),
);
const SCHEMA_SRC = readFileSync(
  new URL("../lib/schema.ts", import.meta.url),
  "utf8",
);

/** The one and only L2D derivation: last two digits of the OP post ID. */
const l2d = (postId) => String(Number(postId) % 100).padStart(2, "0");

/** Pull the SCHEMA_SQL template literal out of the TS module. */
function schemaSql() {
  const m = SCHEMA_SRC.match(/SCHEMA_SQL\s*=\s*`([\s\S]*?)`\s*;/);
  assert.ok(m, "could not locate SCHEMA_SQL template literal in lib/schema.ts");
  return m[1];
}

describe("L2D derivation against the archive fixture", () => {
  test("all 25 archive posts derive their recorded L2D", () => {
    assert.equal(SEED.posts.length, 25, "seed must carry all 25 archive posts");
    for (const p of SEED.posts) {
      assert.equal(
        l2d(p.id),
        p.l2d,
        `post ${p.id} should derive ${p.l2d}`,
      );
    }
  });

  test("L2D is a two-character string and keeps leading zeros", () => {
    const flat = "75665402";
    const value = l2d(flat);
    assert.equal(value, "02");
    assert.equal(typeof value, "string");
    assert.equal(value.length, 2, "leading zero must survive as a string");
    assert.equal(l2d("106719200"), "00");
  });

  test("collisions are preserved, never deduped", () => {
    const values = SEED.posts.map((p) => l2d(p.id));
    const count = (v) => values.filter((x) => x === v).length;
    assert.equal(count("15"), 3, "15 must appear three times");
    assert.equal(count("72"), 2, "72 must appear twice");
    assert.equal(new Set(values).size, 22, "22 distinct L2D values over 25 posts");
  });

  test("the BST thread OP derives 86, and never 01", () => {
    const op = SEED.posts[0];
    assert.equal(op.id, "75633686");
    assert.equal(l2d(op.id), "86");
    assert.notEqual(l2d(op.id), "01", "serial-derived L2D is the fabrication we outlawed");
  });
});

describe("2012-faithful post URL (ShowPost.aspx?PostID=…) carries the real ID", () => {
  test("the thread page renders a ShowPost.aspx?PostID= permalink per post", () => {
    const page = readFileSync(
      new URL("../app/c/clans-and-guilds/t/[slug]/page.tsx", import.meta.url),
      "utf8",
    );
    // The permalink must use the 2012 URL shape with the ARCHIVE id when
    // present (never the serial) — so L2D (last two digits) lives in the URL.
    assert.match(
      page,
      /Forum\/ShowPost\.aspx\?PostID=\$\{archiveId \?\? post\.id\}/,
      "each post must link to ShowPost.aspx?PostID=<id>",
    );
    assert.match(page, /archiveId \?\? post\.id/, "archive id preferred over serial");
  });

  test("the ShowPost.aspx route validates PostID and uses locatePost", () => {
    const route = readFileSync(
      new URL("../app/Forum/ShowPost.aspx/route.ts", import.meta.url),
      "utf8",
    );
    assert.match(route, /POSTID/i, "route reads the PostID query param");
    assert.match(
      route,
      /\\d\{1,9\}/,
      "PostID must be a bounded numeric id, not arbitrary input",
    );
    assert.match(route, /locatePost/, "route resolves through the library resolver");
    assert.match(route, /307/, "route redirects to the canonical thread page");
  });
});

describe("schema must be migration-safe and carry authentic IDs", () => {
  test("SCHEMA_SQL applies cleanly to an empty database", async () => {
    const db = new PGlite();
    await db.waitReady;
    try {
      await db.exec(schemaSql());
    } finally {
      await db.close();
    }
  });

  test("every `alter table` comes after the table it touches is created", () => {
    const sql = schemaSql();
    const created = new Set(
      [...sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(\w+)/gi)].map(
        (m) => m[1].toLowerCase(),
      ),
    );
    for (const m of sql.matchAll(/alter\s+table\s+(\w+)/gi)) {
      assert.ok(
        created.has(m[1].toLowerCase()),
        `alter table ${m[1]} appears before create table ${m[1]} in SCHEMA_SQL — ` +
          `fails with 'relation does not exist' on a fresh database`,
      );
    }
  });

  test("threads carries op_post_id and posts carries post_id", () => {
    const sql = schemaSql().toLowerCase();
    assert.match(sql, /op_post_id/, "threads needs op_post_id (authentic L2D source)");
    assert.match(sql, /post_id/, "posts needs post_id (authentic per-post identity)");
  });

  test("posts.post_id is nullable-unique, not not-null", async () => {
    const db = new PGlite();
    await db.waitReady;
    try {
      await db.exec(schemaSql());
      await db.exec(
        "insert into threads (slug, title, created_at) values ('t','T',now())",
      );
      const t = await db.query("select id from threads");
      const threadId = t.rows[0].id;
      // Demo path: addReply has no authentic post id to supply.
      await db.exec(
        `insert into posts (thread_id, body, author, clan, initials, created_at)
         values (${threadId}, 'live reply', 'HarborLead', 'Harbor Watch', 'HW', now())`,
      );
      // Authentic seed rows must still be dedupe-enforced.
      await db.exec(
        `insert into posts (thread_id, body, author, clan, initials, created_at, post_id)
         values (${threadId}, 'seed', 'twinkie424', 'RIU', 'TW', now(), 75633686)`,
      );
      await assert.rejects(
        db.exec(
          `insert into posts (thread_id, body, author, clan, initials, created_at, post_id)
           values (${threadId}, 'dupe', 'x', 'y', 'z', now(), 75633686)`,
        ),
        /duplicate key|unique/i,
        "a duplicate archive post_id must be rejected by the database",
      );
    } finally {
      await db.close();
    }
  });
});
