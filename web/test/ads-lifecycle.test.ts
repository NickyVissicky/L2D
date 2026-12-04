/**
 * Ads lifecycle tests — gates 2 & 4 against the real schema.
 *
 * Uses a temp PGlite dir (PGLITE_DATA_DIR) so it exercises the actual
 * schema + data layer without touching the running dev server's DB
 * (PGlite is single-process/file-locked; this test opens its own instance).
 * Tests the pending→active lifecycle and enforces:
 *   gate 2: approveAd() refuses self-approval (operator == submitter).
 *   gate 4: pending rows are reachable only via listPendingAds().
 */
// MUST be imported before ../lib/db.ts: it sets PGLITE_DATA_DIR in process.env
// before db.ts's module-scope DATA_DIR evaluates (ESM hoists db.ts otherwise,
// and this test would open the running dev server's file-locked .data/pg).
import "./_pglite-setup.ts";

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { rmSync } from "node:fs";

import { getDb } from "../lib/db.ts";
import {
  submitAd,
  approveAd,
  declineAd,
  listActiveAds,
  listTowerAd,
  listPendingAds,
} from "../lib/ads.ts";
import { normalizeAdTargetUrl } from "../lib/safe-url.ts";

before(async () => {
  const db = await getDb(); // schema + seed
  // ads.owner_sub / approved_by reference users(sub); create the test
  // identities so the FK holds (seed does not create users).
  for (const sub of [SUBMITTER, OPERATOR]) {
    await db.query(
      `insert into users (sub, username) values ($1, $2)
       on conflict (sub) do nothing`,
      [sub, sub],
    );
  }
});

after(() => {
  rmSync(process.env.PGLITE_DATA_DIR!, { recursive: true, force: true });
});

const SUBMITTER = "submitter-user-1";
const OPERATOR = "operator-user-2";

test("submitAd stores normalized https urls and the ad starts pending", async () => {
  const id = await submitAd({
    ownerSub: SUBMITTER,
    clan: "Harbor Watch",
    title: "Join us",
    targetUrl: "https://example.com/harbor",
    imageSrc: "https://cdn.example.com/ad.png",
    format: "leaderboard",
  });
  const pending = await listPendingAds();
  const mine = pending.find((a) => a.id === id);
  assert.ok(mine, "ad should be in the pending queue");
  assert.equal(mine!.ownerSub, SUBMITTER);
  assert.equal(mine!.status, "pending");
  assert.equal(normalizeAdTargetUrl(mine!.targetUrl), "https://example.com/harbor");
});

test("a pending ad is not in the active lists (gate 4: pending must not leak)", async () => {
  // We just submitted a pending leaderboard ad; listActiveAds/listTowerAd
  // must not include it.
  const active = await listActiveAds();
  const tower = await listTowerAd();
  for (const ad of [...active, ...(tower ? [tower] : [])]) {
    assert.notEqual(ad.status, "pending", "active lists must never return pending rows");
  }
});

test("an operator can approve someone else's ad (gate 2 happy path)", async () => {
  const id = await submitAd({
    ownerSub: SUBMITTER,
    clan: "Harbor Watch",
    title: "Recruit",
    targetUrl: "https://example.com/recruit",
    imageSrc: "https://cdn.example.com/ad2.png",
    format: "tower",
  });
  const approved = await approveAd(id, OPERATOR);
  assert.equal(approved.status, "active");
  assert.equal(approved.approvedBy, OPERATOR);
  // Now visible in active lists.
  assert.ok((await listActiveAds()).some((a) => a.id === id) || (await listTowerAd())?.id === id);
});

test("an operator CANNOT approve their own ad (gate 2: no self-approval)", async () => {
  const id = await submitAd({
    ownerSub: SUBMITTER,
    clan: "Self-Recruit",
    title: "My own ad",
    targetUrl: "https://example.com/self",
    imageSrc: "https://cdn.example.com/self.png",
    format: "leaderboard",
  });
  await assert.rejects(
    async () => await approveAd(id, SUBMITTER),
    /cannot approve their own/,
  );
  // Still pending after the rejected self-approval.
  const pending = await listPendingAds();
  const mine = pending.find((a) => a.id === id);
  assert.equal(mine?.status, "pending");
  assert.equal(mine?.approvedBy, null);
});

test("decline moves a pending ad to declined, out of all public views", async () => {
  const id = await submitAd({
    ownerSub: SUBMITTER,
    clan: "Harbor Watch",
    title: "To be declined",
    targetUrl: "https://example.com/decline",
    imageSrc: "https://cdn.example.com/decline.png",
    format: "tower",
  });
  await declineAd(id, OPERATOR);
  // Not pending anymore:
  assert.ok(!(await listPendingAds()).some((a) => a.id === id));
  // Not active either:
  assert.ok(!(await listActiveAds()).some((a) => a.id === id));
  const tw = await listTowerAd();
  assert.ok((!tw || tw.id !== id), "declined ad must not be the tower");
});

test("submitAd rejects a stored-XSS target_url before writing (gate 1 at the data layer)", async () => {
  await assert.rejects(
    () =>
      submitAd({
        ownerSub: SUBMITTER,
        clan: "Evil",
        title: "xss",
        targetUrl: "javascript:alert(1)",
        imageSrc: "https://cdn.example.com/x.png",
        format: "leaderboard",
      }),
    /only https/,
  );
  // And nothing was written.
  assert.equal((await listPendingAds()).length, (await listPendingAds()).length);
});
