import assert from "node:assert/strict";
import { test } from "node:test";

const origin = process.env.L2D_APP_ORIGIN ?? "http://127.0.0.1:3000";
const post = "/Forum/ShowPost.aspx?PostID=";
const board = "/c/clans-and-guilds";
const legacy = `${board}/t/roblox-infantry-unit-bst-heads-up`;
const get = (path) => fetch(new URL(path, origin), { redirect: "manual", signal: AbortSignal.timeout(30000) });
const location = (response) => new URL(response.headers.get("location"), origin);

test("home opens the Clans & Guilds board without the old directory or breadcrumbs", async () => {
  const response = await get("/");
  assert.equal(response.status, 307);
  assert.equal(location(response).pathname, board);
  const html = await (await get(board)).text();
  assert.doesNotMatch(html, /Club Houses|ROBLOX Forum/);
  const links = [...html.matchAll(/class="forumTitle" href="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(links.includes(`${post}75633686`));
  assert.ok(links.length >= 3);
  for (const link of links) {
    assert.match(link, /^\/Forum\/ShowPost\.aspx\?PostID=\d+$/);
    assert.equal((await get(link)).status, 200);
  }
});

test("the archive ID URL renders directly, and a reply ID selects its own page", async () => {
  const opening = await get(`${post}75633686`);
  assert.equal(opening.status, 200);
  const html = await opening.text();
  assert.match(html, /class="thread-layout"/);
  assert.doesNotMatch(html, /Club Houses|ROBLOX Forum/);
  assert.match(html, /href="\/Forum\/ShowPost\.aspx\?page=2&amp;PostID=75633686"/);
  const reply = await get(`${post}75649615`);
  assert.equal(reply.status, 200);
  const replyHtml = await reply.text();
  assert.match(replyHtml, /id="p-75649615"/);
  assert.ok(replyHtml.includes('class="current" aria-current="page">2</span>'), "reply must render on page 2");
});

test("old links redirect to PostID URLs; malformed or missing IDs return 404", async () => {
  const old = await get(`${legacy}?page=2`);
  assert.equal(old.status, 307);
  assert.equal(location(old).search, "?page=2&PostID=75633686");
  const short = await get("/p/1");
  assert.equal(short.status, 307);
  assert.equal(location(short).search, "?PostID=75633686");
  const oldReply = await get(`${legacy}/reply?error=auth`);
  assert.equal(location(oldReply).pathname, "/Forum/AddPost.aspx");
  assert.equal(location(oldReply).search, "?error=auth&PostID=75633686");
  for (const path of [post, `${post}abc`, `${post}999999999`, `${post}75633686&PostID=1`]) {
    assert.equal((await get(path)).status, 404);
  }
});

test("the supplied logo loads and the reply form keeps a PostID URL", async () => {
  const html = await (await get(board)).text();
  assert.match(html, /\/img\/l2d-logo\.png/);
  const logo = await get("/img/l2d-logo.png");
  assert.equal(logo.status, 200);
  assert.match(logo.headers.get("content-type"), /^image\/png/);
  const compose = await get("/Forum/AddPost.aspx?PostID=75633686");
  assert.equal(compose.status, 200);
  assert.match(compose.headers.get("set-cookie"), /csrf/i);
  const form = await compose.text();
  assert.match(form, /name="csrf" value="[^"]+"/);
  assert.match(form, /href="\/Forum\/ShowPost\.aspx\?PostID=75633686"/);
});