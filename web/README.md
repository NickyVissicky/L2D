# Project L2D — Clans & Guilds (local web slice)

A local-only slice of the Project L2D forum: a seeded **Clans & Guilds** board,
a chronological thread, and a reply flow whose posts are persisted on the
server in **PostgreSQL**, so a reply written in one browser is visible in any
other browser pointed at the same address.

The original standalone prototype is preserved unchanged at
[`../index.html`](../index.html) and is the visual/interaction reference.

## Stack

| Piece      | Choice                                                        |
| ---------- | ------------------------------------------------------------- |
| Framework  | Next.js 15.5.29, App Router, TypeScript                       |
| Styling    | Plain CSS (`app/globals.css`), ported from `index.html`       |
| Database   | PostgreSQL 19 via `@electric-sql/pglite` 0.6.1 (embedded WASM) |
| Runtime    | Node.js 24, server components + route handlers                 |

### About the database (important)

This machine has no PostgreSQL server, `psql`, or Docker, so the slice uses
**PGlite**: the real PostgreSQL engine compiled to WebAssembly, running inside
the Next.js server process and persisted to `web/.data/pg/`. It is PostgreSQL
semantics (`serial`, `timestamptz`, row comparisons) but it is **not** a
hosted PostgreSQL server, and the database is single-process/file-locked.

All database access is isolated in `lib/db.ts`. To move to a hosted
PostgreSQL later, replace `openDatabase()` with a `pg` client reading
`DATABASE_URL`; the SQL in `lib/schema.ts` and the queries in `lib/forum.ts`
do not change.

## Setup

```bash
cd web
npm install
npm run dev
```

Open <http://127.0.0.1:3000>. The first request creates the schema and seeds
two threads / thirteen posts (deterministic 2013 timestamps).

Reset to a fresh seed (stop the dev server first):

```bash
cd web
npm run db:reset
npm run dev
```

Optional: `PGLITE_DATA_DIR=/absolute/path` overrides the data directory
(see `.env.example`).

## Routes

| Route                                            | Purpose                                                      |
| ------------------------------------------------ | ------------------------------------------------------------ |
| `/`                                              | Forum directory (Club Houses → Clans & Guilds)               |
| `/c/clans-and-guilds`                            | Seeded board, threads sorted by most recent post             |
| `/c/clans-and-guilds/t/saturday-scrimmage`       | Thread, 10 posts per page, oldest first                      |
| `/c/clans-and-guilds/t/saturday-scrimmage/reply` | Reply form (plain HTML form POST)                            |
| `POST /api/reply`                                | Validates (same-site, CSRF, rate), fail-closed auth, 303 → `/p/:id` |
| `GET /p/:id`                                     | **Stable resolver**: 307 → thread page + `#p-:id` anchor     |

### Post resolver contract

`GET /p/<postId>` computes the post's 1-based rank within its thread using the
same `(created_at, id)` ordering the thread renders with, then redirects:

```
/p/14  →  307  →  /c/clans-and-guilds/t/saturday-scrimmage?page=2#p-14
```

It returns 404 for unknown ids and non-numeric ids. Because page is computed at
request time, a link keeps resolving correctly as the thread grows.

Posting is a **native form POST**, not a client-side server action. The
browser follows `303 → /p/:id → 307 → canonical page#anchor` as real HTTP
navigations, so the address bar and the `:target` scroll stay correct even when
the new post starts a new page (post 11 of a 10-per-page thread).

## Identity and access

- **Reads are signed out** — no login required to view the board/threads.
- **Writes are fail-closed**: the reply route requires a valid server-side
  session (`lib/auth.ts`). No session → `303 ?error=auth`, nothing written.
  There is deliberately **no demo fallback identity** — a fallback would turn
  an auth failure into silent impersonation. Sessions are keyed on the Roblox
  `sub` (numeric UserId), never the username; idle 7-day sliding + absolute
  30-day caps; revocation deletes the session rows.
- The reply flow also enforces: same-site origin check, double-submit CSRF
  (cookie `l2d_csrf` + hidden field), and a per-identity rate limiter
  (5 replies / 30 s).
- The Roblox **OAuth callback is not yet wired** — it lands when the
  developer.roblox.com app registration is complete. Until then, the
  fail-closed foundation is in place and no one can post.

## Local only — no public deployment

The dev/start scripts bind `127.0.0.1` only. There is no deployment config,
container, or public URL. The database is a local directory. Do not expose
this server to a network until the OAuth callback is wired: the write path is
fail-closed today, but the sign-in flow that would let real users post
legitimately does not exist yet.

## Verification

```bash
cd web
npm test            # reviewer contract tests (8): L2D derivation, schema, migration
npm run typecheck   # tsc --noEmit
npm run build       # production build, all routes dynamic
```

Schema changes are migration-safe (`create table` + `alter table add column if
not exists`), but a full data reset is `npm run db:reset` — stop the dev server
first. The seed now loads the real 2012 archive thread (BST Heads-up, OP post
ID 75633686 → L2D `86`) from `lib/archive-seed.json`, generated by
`scripts/import-archive.py`.

Browser QA evidence for this slice lives in
[`QA-REPORT.md`](./QA-REPORT.md) and
[`qa-evidence.json`](./qa-evidence.json), with screenshots in `qa-*.png`.
The test used two isolated browser profiles (separate storage) and crossed a
page boundary.

## Known limitations

- PGlite is embedded, not a hosted PostgreSQL server; one server process only.
- No accounts yet: the OAuth callback is pending the developer.roblox.com app
  registration, so the fail-closed write path currently blocks everyone.
- Seeded content is fictional and timestamps are fixed, so new posts always
  sort to the bottom of a thread and to the top of the board.
- No editing, deletion, quoting, search, or moderation.
