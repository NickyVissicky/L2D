#!/usr/bin/env node
// Deletes the local PGlite data directory so the next server start reseeds.
// Usage: npm run db:reset   (stop the dev server first)
import { rmSync } from "node:fs";
import path from "node:path";

const dir =
  process.env.PGLITE_DATA_DIR?.trim() ||
  path.join(process.cwd(), ".data", "pg");

rmSync(dir, { recursive: true, force: true });
console.log(`Removed ${dir}. Start the server to reseed.`);
