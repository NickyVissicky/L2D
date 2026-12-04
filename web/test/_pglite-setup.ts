/**
 * Runs FIRST in ads-lifecycle.test.ts (imported before lib/db.ts) so that
 * PGLITE_DATA_DIR is set in process.env BEFORE lib/db.ts's module-scope
 * `const DATA_DIR = process.env.PGLITE_DATA_DIR ...` evaluates. Without this
 * ordering, ESM hoists `lib/db.ts` before this body runs and the lifecycle
 * test would open the DEFAULT web/.data/pg — colliding with the running dev
 * server's single-process PGlite file lock. A dedicated import-first module
 * is the deterministic way to win the ordering.
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.PGLITE_DATA_DIR = mkdtempSync(path.join(tmpdir(), "l2d-ads-lifecycle-"));

// node --test does NOT set NODE_ENV; this file runs before lib/db.ts and
// lib/auth.ts evaluate, so set it here — it's what unlocks the TEST-ONLY
// mintOperatorSessionForTest fixture. Without this, that helper refuses
// (correctly) and the two-session test can never express 403-vs-200.
// TypeScript types NODE_ENV as read-only; the cast is required to set it.
(process.env as Record<string, string | undefined>).NODE_ENV = "test";

// Re-export nothing; side-effect only.
export {};
