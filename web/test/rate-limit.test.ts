/**
 * Rate limiter unit tests — prove per-identity isolation with zero DB
 * pollution (review decision: don't write junk posts into the demo database).
 * A fake clock drives the sliding window deterministically; the budget must
 * stay, and remain, per-identity.
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { SlidingWindowRateLimiter } from "../lib/rate-limit.ts";

describe("rate limiter is per-identity, not a global counter", () => {
  test("a burst past the budget from identity A never leaks to identity B", () => {
    let now = 0;
    const limiter = new SlidingWindowRateLimiter(3, 10_000, () => now);

    // A spends its whole budget: 3 allowed, 4th limited.
    assert.equal(limiter.isLimited("a"), false);
    assert.equal(limiter.isLimited("a"), false);
    assert.equal(limiter.isLimited("a"), false);
    assert.equal(limiter.isLimited("a"), true, "A is limited after 3 hits");

    // B is untouched even though A is over budget.
    assert.equal(limiter.isLimited("b"), false, "B still has a full budget");
    assert.equal(limiter.isLimited("b"), false);
    assert.equal(limiter.isLimited("b"), false);
    assert.equal(limiter.isLimited("b"), true, "B limited only after its own 3");
  });

  test("hits expire after the window slides", () => {
    let now = 0;
    const limiter = new SlidingWindowRateLimiter(2, 10_000, () => now);

    assert.equal(limiter.isLimited("a"), false);
    assert.equal(limiter.isLimited("a"), false);
    assert.equal(limiter.isLimited("a"), true); // at 2 hits, budget spent

    now = 10_001; // slide past the whole window
    assert.equal(limiter.isLimited("a"), false, "budget refills after the window");
  });

  test("older hits do not count once inside the window they fall out of", () => {
    let now = 0;
    const limiter = new SlidingWindowRateLimiter(2, 10_000, () => now);

    limiter.isLimited("a"); // t=0
    now = 9_000;
    limiter.isLimited("a"); // t=9000
    now = 9_001;
    assert.equal(limiter.isLimited("a"), true, "two hits in window = limited");
    now = 10_001; // t=0 hit falls out, only t=9000 remains
    assert.equal(limiter.isLimited("a"), false, "window slid past the first hit");
  });
});