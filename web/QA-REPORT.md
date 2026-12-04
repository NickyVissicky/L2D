# QA report — shareable scrimmage reply (t_953419c3)

**Verdict: PASS**, with one environment note (PGlite, not a hosted PostgreSQL
server) and one cosmetic proxy note (documented below).

Date: 2026-12-03 · Server: `http://127.0.0.1:3000` · Slice: `web/`

## What was tested

The Clans & Guilds slice was exercised in **two isolated browser profiles**
(each with its own empty `localStorage`, no shared cookies) against a fresh
seed. The reply was written in browser A and read back in browser B, and the
new post was deliberately placed on a **new page** (post 11 of a 10-per-page
thread) to prove the `/p/:id` resolver crosses the page boundary.

## Results

| # | Check | Result |
| - | ----- | ------ |
| 1 | Signed-out board read, seeded order (practice first, scrimmage second) | PASS |
| 2 | Chronological thread, 10 posts on page 1, #1–#10 | PASS |
| 3 | Reply form is a native `POST /api/reply`; demo identity clearly marked | PASS |
| 4 | Posting lands on `?page=2#p-14`, post #11, anchor is `:target` | PASS |
| 5 | Page 1 still has exactly 10 posts; reply only on page 2 | PASS |
| 6 | Separate browser B (empty storage) sees the reply: scrimmage first, 10 replies, HarborLead | PASS |
| 7 | `GET /p/14` in B → canonical page 2 + `#p-14` anchor | PASS |
| 8 | Pager navigation page 1 → page 2 | PASS |
| 9 | Empty reply rejected with visible error | PASS |
| 10 | Forged `author`/`clan`/`initials` fields ignored; post saved as HarborLead | PASS |

HTTP route checks: `/`, board, thread, reply page = 200; `/p/1` and `/p/10` =
307 to the correct page + anchor; `/p/999` and `/p/abc` = 404.

Build checks: `npx tsc --noEmit` passes; `npx next build` passes with every
application route dynamic (`ƒ`).

## Evidence

- `qa-evidence.json` — step-by-step observed values, HTTP checks, hashes.
- `qa-browser-a-board-before.png` — seeded board in browser A.
- `qa-browser-a-thread-before.png` — page 1 of the thread before posting.
- `qa-browser-a-after-page2.png` — after posting, page 2 with the new reply.
- `qa-browser-b-board-after.png` — browser B's board after A posted.
- `qa-browser-b-resolver.png` — browser B on `/p/14` landing page 2 anchored.

The HTML reference `../index.html` was not modified; its SHA-256 still matches
the parent QA (`751d5e8a…`).

## Environment notes (not product defects)

1. **PGlite, not hosted PostgreSQL.** This machine has no PostgreSQL server,
   `psql`, or Docker. Per the operator instruction, the slice uses
   `@electric-sql/pglite` 0.6.1 — real PostgreSQL 19 compiled to WASM, embedded
   in the Next process and file-backed at `web/.data/pg`. It is PostgreSQL
   semantics, but it is not a hosted server; the swap point to `pg` +
   `DATABASE_URL` is isolated in `web/lib/db.ts`.
2. **Proxy host rewrite.** The browser automation presents `Host: localhost`,
   so final URLs display `localhost:3000` even when navigated to `127.0.0.1`.
   Direct `curl -H "Host: 127.0.0.1:3000"` shows the application preserves the
   request host in `Location` headers. No application workaround is involved.
3. The database was reset to the documented seed after QA; re-running
   `npm run dev` and posting reproduces the exact flow (new post id may differ).
