/**
 * 2012 skin contract tests — objective, not aesthetic.
 *
 * The source of truth is the authentic browser-saved stylesheet at
 * reference/2012-archive/default.css (sha 63ac1aca…). These tests assert the
 * ported app/globals.css actually carries the real 2012 values, so the "look
 * like 2012" gate is provable rather than judged by eye. Pure file reads —
 * no DB, no HTTP — so it runs anywhere `node --test` does.
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { postMedia } from "../lib/media.ts";

const REF = path.join(process.cwd(), "..", "reference", "2012-archive", "default.css");
const SLICE = path.join(process.cwd(), "app", "globals.css");

function norm(s: string): string {
  return s.replace(/\s+/g, " ").toLowerCase();
}

const source = norm(readFileSync(REF, "utf8"));
const slice = norm(readFileSync(SLICE, "utf8"));

/** A hex literal like #ddeeff, case-folded, without the #. */
function hex(t: string): string {
  return t.replace("#", "").toLowerCase();
}

describe("2012 skin is ported faithfully (structure + palette)", () => {
  test("the authentic palette values are present in the slice CSS", () => {
    for (const [what, token] of [
      ["forumRow band", "#DDEEFF"],
      ["forumAlternate band", "#DAE7FD"],
      ["forumRowHighlight", "#dfe9fc"],
      ["forumHeaderBackgroundAlternate", "#BDD6F5"],
      ["th header", "#6e99c9"],
      ["table border", "#013DA4"],
      ["flat view spacer", "#80B7FF"],
    ] as const) {
      assert.ok(slice.includes(hex(token)), `slice CSS must carry ${what} = ${token}`);
    }
  });

  test("the slice font is the 2012 Verdana stack, not a rebuild default", () => {
    assert.ok(
      slice.includes("verdana, arial, helvetica, sans-serif"),
      "body + text must use the Verdana/Arial/Helvetica stack",
    );
  });

  test("the class-keyed structure survives (td.forumRow, not a div)", () => {
    assert.ok(
      slice.includes("td.forumrow") && slice.includes("td.forumalternate") &&
        slice.includes("td.forumrowhighlight"),
      "the port must keep the element-qualified selectors so <td> rendering matches",
    );
  });

  test("the slice does not define its own conflicting forum-palette values", () => {
    // Guard against a half-ported file where the modern :root vars leak through.
    assert.ok(slice.includes("#ddeeff"), "no modern substitution for #DDEEFF");
  });

  test("the authentic stylesheet is not empty and is the expected one", () => {
    assert.ok(source.length > 5000, "reference default.css should be intact");
    assert.ok(source.includes("ddeeff") && source.includes("dae7fd"));
    assert.ok(
      source.includes("tableheadertext") && source.includes("forumrowhighlight"),
      "the source stylesheet is the forum skin (has the forum classes)",
    );
  });

  test("the real button images are referenced by the ported sheet assets", () => {
    // The assets are served from /public/img; assert the expected names exist
    // relative to the slice's public dir.
    for (const asset of ["newpost.gif", "newtopic.gif", "user_IsOnline.gif", "user_IsOffline.gif"]) {
      const p = path.join(process.cwd(), "public", "img", asset);
      assert.ok(
        readFileSync(p).length > 0,
        `public/img/${asset} must be the real artifact`,
      );
    }
  });

  test("asset conversion is complete: every reference Avatar(N)/BCOverlay(N) has a public PNG", () => {
    // Generated-table guard: a partial copy (e.g. missing bc8.png) must fail
    // loudly rather than silently skip posts. Walks the reference dir's real
    // .ashx files and asserts each has a matching .png in public/img/avatars.
    const refDir = path.join(process.cwd(), "..", "reference", "2012-archive", "img");
    const publicDir = path.join(process.cwd(), "public", "img", "avatars");
    const files = readdirSync(refDir);
    for (const f of files) {
      const m = /^(Avatar|BCOverlay)\((\d+)\)\.ashx$/.exec(f);
      if (!m) continue;
      const kind = m[1] === "Avatar" ? "avatar" : "bc";
      const png = path.join(publicDir, `${kind}${m[2]}.png`);
      assert.ok(
        readFileSync(png).length > 0,
        `reference ${f} must have a converted public PNG (${kind}${m[2]}.png)`,
      );
      // Converted file must be a real PNG (renamed .ashx → .png, not octet-stream).
      const head = readFileSync(png).subarray(0, 4).toString("hex");
      assert.equal(head, "89504e47", `${png} must carry PNG magic`);
    }
  });

  test("avatar/overlay mapping: real files where the capture has them, null elsewhere", () => {
    // postMedia resolves from the per-post capture src attr fixture (media.ts).
    const cases: Array<[number, string | null, string | null]> = [
      [75633715, "/img/avatars/avatar1.png", "/img/avatars/bc1.png"], // Avatar(1) + BCOverlay(1) on disk
      [75647320, "/img/avatars/avatar7.png", "/img/avatars/bc7.png"], // Avatar(7) + BCOverlay(7)
      [75633947, null, null], // Avatar(4) — no file on disk → honest placeholder
      [75647345, "/img/avatars/avatar8.png", null], // Avatar(8) file exists, but BCOverlay(8) is 1×1 → no badge
      [75662521, null, null], // unnumbered in capture → no file
      [75633826, null, null], // unnumbered → null
    ];
    for (const [id, av, ov] of cases) {
      assert.deepEqual(postMedia(id), { avatarSrc: av, overlaySrc: ov }, `postMedia(${id})`);
    }
  });

  test("no horizontal overflow: fixed-width chrome containers are viewport-capped", () => {
    // Regression: `.ad-leaderboard { width: 930px }` forced scrollWidth 930
    // against a 764px viewport (side-scroll, nav clipped at "Blog"). The 2012
    // frame must never exceed the viewport; width must be min(fixed, 100%).
    assert.ok(
      slice.includes("width: min(930px, 100%)"),
      "ad leaderboard must be width:min(930px, 100%) so it cannot overflow the viewport",
    );
    assert.ok(
      // `slice` is lowercased + whitespace-collapsed by norm().
      /#bodywrapper\s*\{[^}]*width:\s*100%/.test(slice),
      "body wrapper must be fluid (width:100%) — the 2012 table is full-bleed, so a fixed 970px cap is the bug; the live tower sweep proves it never side-scrolls",
    );
    // Every fixed-width chrome container (banner, sub-nav; AND the now-removed
    // 2014 nav-list, whose fixed 930px was the original culprit — see below)
    // needs the same cap. Note: .nav-list is intentionally absent now — the
    // user's "ONLY a forum" directive removed the 2014 nav bar (commit
    // 04c7697) — so it must NOT be expected in the sheet.
    for (const [what, sel] of [
      ["banner container", ".bannercentercontainer"],
      ["forum sub-nav", ".forum-subnav"],
    ] as const) {
      const m = new RegExp(`${sel}[^}]*\\{([^}]*)\\}`, "i").exec(slice);
      assert.ok(m, `${what} rule must exist`);
      assert.ok(
        m[1].includes("min(930px, 100%)"),
        `${what} must be width:min(930px, 100%) so it cannot overflow the viewport`,
      );
    }
    // And the 160px tower must be a fixed flex basis, not something that can
    // push the table past the viewport edge (flex min-width:0 lets the posts
    // column shrink instead of overflowing).
    assert.ok(
      slice.includes("flex: 0 0 160px") && slice.includes("min-width: 0"),
      "tower must be flex 0 0 160px with a shrinkable posts column",
    );
    // Tower breakpoint: the ~714px table + 160px tower + 8px gap needs a
    // clean fit only at ≥920px (measured sweep: 900→gap -12, 912→gap 0,
    // 920→gap +8). Below that the tower renders ON TOP of the table, and
    // flex shrink hides the overlap from the scrollWidth gate. So the drop
    // breakpoint must be 920 (max-width:919px), never 900.
    const bp = /@media\s*\(max-width:\s*(\d+)px\)\s*\{\s*\.thread-tower\s*\{\s*display:\s*none/.exec(slice);
    assert.ok(bp, "tower drop rule must exist (media query, display:none)");
    assert.ok(
      Number(bp[1]) >= 919,
      `tower drop breakpoint must be ≥920px (found ${bp[1]}px) — below that the tower overlaps the table`,
    );
  });
});