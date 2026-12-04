/**
 * Ads lifecycle + authorization tests against the real schema.
 *
 * Uses a temp PGlite dir (PGLITE_DATA_DIR) so it exercises the actual
 * schema + data layer without touching the running dev server's DB
 * (PGlite is single-process/file-locked; this test opens its own instance).
 *
 * Covers:
 *   gate 1: submitAd rejects stored-XSS urls before writing.
 *   gate 2: approveAd refuses self-approval (operator == submitter).
 *   gate 3: pending→active lifecycle, decline leaves all public views.
 *   gate 4: pending rows never appear in active lists.
 *   AUTHORIZATION: approveAd/declineAd/listPendingAds throw
 *     OperatorRequiredError (403-equivalent) for a non-operator;
 *     the operator fixture comes from a TEST-ONLY mint that refuses to run
 *     outside NODE_ENV=test (so authorization bugs can't hide in the fixture).
 */
// MUST be imported before ../lib/db.ts: it sets PGLITE_DATA_DIR + NODE_ENV in
// process.env before db.ts/auth.ts module-scope values evaluate (ESM hoists
// db.ts otherwise, and this test would open the dev server's locked .data/pg).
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
  OperatorRequiredError,
} from "../lib/ads.ts";
import { normalizeAdTargetUrl } from "../lib/safe-url.ts";
import { mintOperatorSessionForTest, resolveAuthor } from "../lib/auth.ts";

const SUBMITTER = "submitter-user-1"; // a normal (non-operator) player
const OPERATOR = "operator-user-2"; // promoted to operator in before()

before(async () => {
  const db = await getDb(); // schema + seed
  // ads.owner_sub / approved_by reference users(sub); create the submitter.
  await db.query(
    `insert into users (sub, username) values ($1, $2)
     on conflict (sub) do nothing`,
    [SUBMITTER, SUBMITTER],
  );
  // Mint a real operator session via the TEST-ONLY helper — puts OPERATOR on
  // the operators table AND gives a resolvable session so the two-session
  // test is genuine.
  const opSession = await mintOperatorSessionForTest(OPERATOR, OPERATOR);
  const op = await resolveAuthor(opSession);
  assert.equal(op?.sub, OPERATOR, "minted operator session must resolve");
});

after(() => {
  rmSync(process.env.PGLITE_DATA_DIR!, { recursive: true, force: true });
});

test("submitAd stores normalized https urls and the ad starts pending", async () => {
  const id = await submitAd({
    ownerSub: SUBMITTER,
    clan: "Harbor Watch",
    title: "Join us",
    targetUrl: "https://example.com/harbor",
    imageSrc: "https://cdn.example.com/ad.png",
    format: "leaderboard",
  });
  const pending = await listPendingAds(OPERATOR);
  const mine = pending.find((a) => a.id === id);
  assert.ok(mine, "ad should be in the operator's pending queue");
  assert.equal(mine!.ownerSub, SUBMITTER);
  assert.equal(mine!.status, "pending");
  assert.equal(normalizeAdTargetUrl(mine!.targetUrl), "https://example.com/harbor");
});

test("a pending ad is not in the active lists (gate 4: pending must not leak)", async () => {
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
  assert.ok(
    (await listActiveAds()).some((a) => a.id === id) || (await listTowerAd())?.id === id,
  );
});

test("an operator CANNOT approve their own ad (gate 2: no self-approval)", async () => {
  const id = await submitAd({
    ownerSub: OPERATOR, // operator submits her own ad
    clan: "Operator's Clan",
    title: "My own ad",
    targetUrl: "https://example.com/op-self",
    imageSrc: "https://cdn.example.com/op-self.png",
    format: "leaderboard",
  });
  await assert.rejects(
    async () => await approveAd(id, OPERATOR),
    /cannot approve their own/,
  );
  const pending = await listPendingAds(OPERATOR);
  const mine = pending.find((a) => a.id === id);
  assert.equal(mine?.status, "pending");
  assert.equal(mine?.approvedBy, null);
});

test("a NON-OPERATOR cannot approve, decline, or read the pending list (403)", async () => {
  const id = await submitAd({
    ownerSub: SUBMITTER,
    clan: "Harbor Watch",
    title: "Guarded",
    targetUrl: "https://example.com/guarded",
    imageSrc: "https://cdn.example.com/guarded.png",
    format: "leaderboard",
  });
  await assert.rejects(async () => await approveAd(id, SUBMITTER), OperatorRequiredError);
  await assert.rejects(async () => await declineAd(id, SUBMITTER), OperatorRequiredError);
  await assert.rejects(async () => await listPendingAds(SUBMITTER), OperatorRequiredError);
  // Unchanged by the denied attempts: still pending, no approver.
  const pending = await listPendingAds(OPERATOR);
  const mine = pending.find((a) => a.id === id);
  assert.equal(mine?.status, "pending");
  assert.equal(mine?.approvedBy, null);
});

test("the test-only operator mint refuses to run outside NODE_ENV=test", async () => {
  const saved = (process.env as Record<string, string | undefined>).NODE_ENV;
  (process.env as Record<string, string | undefined>).NODE_ENV = "production";
  try {
    await assert.rejects(
      async () => await mintOperatorSessionForTest("unprivileged", "hacker"),
      /TEST-ONLY/,
    );
  } finally {
    (process.env as Record<string, string | undefined>).NODE_ENV = saved;
  }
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
  assert.ok(!(await listPendingAds(OPERATOR)).some((a) => a.id === id));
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
  const pending = await listPendingAds(OPERATOR);
  assert.ok(!pending.some((a) => a.title === "xss"));
});