/**
 * Sliding-window rate limiter keyed by a caller-supplied identity string
 * (e.g. client IP today, user id once auth lands). Pure and injectable: the
 * clock is passed in so tests can advance it deterministically and assert the
 * budget is, and stays, per-identity — a burst from one identity must never
 * leak into another.
 *
 * Written with plain field declarations (no TypeScript parameter properties)
 * so Node's type-stripping can run it directly in the test suite.
 */
export class SlidingWindowRateLimiter {
  private readonly max: number;
  private readonly windowMs: number;
  private readonly now: () => number;
  private readonly hits: Map<string, number[]> = new Map();

  /** @param max highest number of hits allowed within the window. */
  constructor(max: number, windowMs: number, now: () => number = Date.now) {
    this.max = max;
    this.windowMs = windowMs;
    this.now = now;
  }

  /** Returns true if the identity is over its budget and the hit is rejected. */
  isLimited(identity: string): boolean {
    const cutoff = this.now() - this.windowMs;
    const recent = (this.hits.get(identity) ?? []).filter((t) => t >= cutoff);

    if (recent.length >= this.max) {
      this.hits.set(identity, recent);
      return true;
    }
    recent.push(this.now());
    this.hits.set(identity, recent);
    return false;
  }
}