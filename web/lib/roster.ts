import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Author roster for the 2012 faithful author column (Joined / Total Posts).
 *
 * The Wayback capture never kept per-user totals as editable rows; the only
 * authentic numbers live in the archive thread seed (lib/archive-seed.json)
 * under `authors`, keyed by username. This lookup returns those real values;
 * authors not in the archive (e.g. the demo-identity posts) fall back to a
 * stable placeholder so the column never reads blank.
 */

type AuthorMeta = {
  joined: string;
  totalPosts: string;
};

let roster: Map<string, AuthorMeta> | null = null;

function loadRoster(): Map<string, AuthorMeta> {
  if (roster) return roster;
  roster = new Map();
  try {
    const data = JSON.parse(
      readFileSync(path.join(process.cwd(), "lib", "archive-seed.json"), "utf8"),
    ) as {
      authors: Record<string, { joined?: string; totalPosts?: string }>;
    };
    for (const [name, meta] of Object.entries(data.authors ?? {})) {
      roster.set(name.toLowerCase(), {
        joined: meta.joined ?? "—",
        totalPosts: meta.totalPosts ?? "—",
      });
    }
  } catch {
    // No roster available; lookups fall through to the placeholder.
  }
  return roster;
}

const FALLBACK: AuthorMeta = { joined: "—", totalPosts: "—" };

export function authorMeta(username: string | null | undefined): AuthorMeta {
  if (!username) return FALLBACK;
  return loadRoster().get(username.toLowerCase()) ?? FALLBACK;
}