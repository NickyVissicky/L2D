# PROVENANCE

What's in this repository, where each part came from, and how it's licensed.

## `web/` — the project code (MIT)

The Next.js application in `web/` is original code written for Project L2D
(see `web/README.md` for architecture). It is MIT-licensed (see `LICENSE`).

## `reference/` — archived third-party material (NOT MIT)

`reference/2012-archive/` contains browser-saved captures of the 2012 Roblox
forum pages, recovered from the Wayback Machine and from the user's own
browser-save of the live pages at the time. This includes:

| File | Source | Provenance |
| --- | --- | --- |
| `default.css` | 2012 Roblox `ShowPost.aspx` page stylesheet | Browser-saved capture; sha256 `63ac1aca…` |
| `AllCSS.ashx.raw` / `AllCSS.ashx` | 2012 Roblox site-wide stylesheet | Wayback capture |
| `1.html`, `2.html` | 2012 Roblox `userads/1` and `userads/2` (player-ad pages, 728×90 and 160×600) | Wayback capture |
| `img/` | 2012-era Roblox forum image assets (avatars, BC badges, icons) | Wayback capture |

These files are **not** original to this project and are **not** covered by the
MIT license. They are retained solely as the fidelity reference the project is
built against: the ported classes, palette, and assets in `web/` derive from
them. If you redistribute or build on this repository, treat `reference/` as
third-party material subject to whatever rights Roblox Corporation (or the
respective asset owners) holds in the original 2012 site assets.

## Repos evaluated and NOT used

During development the team evaluated two public reconstructions:

- `real608/2012-roblox` (GPL-3.0)
- `Xammand/2011-Roblox` (GPL-3.0)

Both were verified **not to contain** the forum thread-page classes
(`forumRow`, `forumAlternate`, `tableHeaderText`, `normalTextSmall`, etc.)
that `reference/2012-archive/default.css` carries, so neither is incorporated
into the code here. They remain cited-not-copied. Their GPL-3.0 status is the
reason their CSS is not mixed into this MIT slice.

## Why the initials-placeholder avatars

Of the 20 numbered avatar references in the archived thread capture, only five
had real image files recovered (`Avatar(1),(2),(3),(7),(8)`); the rest render
as an honest initials placeholder rather than an invented assignment. This is
a fidelity decision, not a missing feature.
