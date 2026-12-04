import path from "node:path";
import { mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { SCHEMA_SQL } from "./schema.ts";
import { seedIfEmpty } from "./seed.ts";

/**
 * Database driver: PGlite.
 *
 * PGlite is PostgreSQL compiled to WASM, running embedded in this Next.js
 * server process and backed by files on disk. The SQL, types and constraints
 * are ordinary PostgreSQL. If a hosted PostgreSQL is introduced later, only
 * this module changes: replace openDatabase() with a `pg` client that reads
 * DATABASE_URL, keep the same query helpers in lib/forum.ts.
 */
const DATA_DIR =
  process.env.PGLITE_DATA_DIR?.trim() ||
  path.join(process.cwd(), ".data", "pg");

declare global {
  // eslint-disable-next-line no-var
  var __l2dDbPromise: Promise<PGlite> | undefined;
}

async function openDatabase(): Promise<PGlite> {
  // PGlite's node adapter mkdirs only the leaf; create parents ourselves.
  mkdirSync(DATA_DIR, { recursive: true });
  const db = new PGlite(DATA_DIR);
  await db.waitReady;
  await db.exec(SCHEMA_SQL);
  await seedIfEmpty(db);
  return db;
}

/** One process-wide connection; Next dev/route bundles share globalThis. */
export function getDb(): Promise<PGlite> {
  if (!globalThis.__l2dDbPromise) {
    globalThis.__l2dDbPromise = openDatabase();
  }
  return globalThis.__l2dDbPromise;
}

export function databaseLabel(): string {
  return `PGlite (embedded PostgreSQL/WASM, file-backed) · ${DATA_DIR}`;
}
