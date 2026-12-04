# Project L2D

A faithful remake of the **2012 Roblox Clans & Guilds forums** — the look, the
layout, the L2D meme, and player-made clan ads.

## What it is

- **The 2012 forum skin, ported from the real thing.** The stylesheet in
  `reference/2012-archive/default.css` (a browser-saved capture of the live
  2012 `ShowPost.aspx` pages) is the source of truth: real classes
  (`forumRow`, `forumAlternate`, `tableHeaderText`), real palette
  (`#DDEEFF`/`#DAE7FD`/`#013DA4`), real icons and assets.
- **The full 2012 chrome.** Banner + nav (My ROBLOX · Games · Catalog · People
  · Build · Builders Club · Contests · Forum · Blog · Help), the forum
  sub-nav, and the player-ad system — 728×90 leaderboard on the board,
  160×600 right-rail tower on thread pages, exactly the two sizes the 2012
  `userads` pages offered.
- **L2D.** The meme from the original forums: every thread's L2D is the last
  two digits of its OP post id (e.g. `75633686` → **L2D 86**), derived
  server-side, never random.
- **Fail-closed auth foundation.** Sessions keyed on Roblox `sub`, no demo
  fallback identity, CSRF + same-site + rate-limit gates on the write path.
  (OAuth callback lands once the developer.roblox.com app is registered.)

## Layout

```
web/          Next.js 15 app (TypeScript, PGlite/PostgreSQL)
reference/    Archived 2012 Roblox material — fidelity reference, NOT MIT
LICENSE       MIT (code only; see PROVENANCE.md for the reference/ carve-out)
PROVENANCE.md Where every asset came from, and the repos evaluated + rejected
```

## Run it

```bash
cd web
npm install
npm run dev        # http://127.0.0.1:3000
npm test           # 29 tests
npm run typecheck
```

First request creates the schema and seeds the real 2012 BST thread.
Reset: `npm run db:reset` (stop the dev server first).

## Status

Board + thread skin, 2012 chrome, and the player-ad system are done and
reviewed (29/29 tests, overflow + tower geometry swept in a real browser).
Next: the ad submit/approve UI, then the Roblox OAuth callback.

See `web/README.md` for the full architecture.
