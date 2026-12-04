/**
 * Auth boundary for the L2D slice.
 *
 * FAIL-CLOSED (review gate, blocking): resolveAuthor returns null when there
 * is no valid session, and callers must 401 / write nothing. There is NO
 * fallback to the demo identity here — shipping a demo fallback as a default
 * branch turns an auth failure into silent impersonation. The demo identity
 * existed only while the slice had no auth; it is deliberately not reachable
 * from this module.
 *
 * Identity is keyed on `sub` (numeric Roblox UserId), never username — a
 * rename must not orphan or recycle identity. The httpOnly cookie carries only
 * the opaque session id; the session row carries idle + absolute expiry.
 */
import { getDb } from "./db.ts";
import { randomUUID } from "node:crypto";
import type { PostAuthor } from "./forum";

export const SESSION_COOKIE = "l2d_session";
export const IDLE_TIMEOUT_MS = 7 * 24 * 3600 * 1000; // 7 days, slides on use
export const ABSOLUTE_TIMEOUT_MS = 30 * 24 * 3600 * 1000; // 30 days, never slides

export type AuthUser = {
  id: number;
  sub: string;
  username: string;
};

/**
 * Resolves the author for a request from its session cookie.
 *
 * Returns null when: no cookie, unknown session id, idle-expired, or
 * absolute-expired. Slides the idle window on every successful use. This is
 * the ONLY author source for writes — never read from the client.
 */
export async function resolveAuthor(sessionId: string | null): Promise<AuthUser | null> {
  if (!sessionId) return null;

  const db = await getDb();
  const result = await db.query<{
    id: number;
    sub: string;
    username: string;
    idle_expires_at: string;
    absolute_expires_at: string;
  }>(
    `select u.id, u.sub, u.username, s.idle_expires_at, s.absolute_expires_at
       from sessions s
       join users u on u.id = s.user_id
      where s.id = $1`,
    [sessionId],
  );
  const row = result.rows[0];
  if (!row) return null;

  const now = new Date();
  if (new Date(row.idle_expires_at) <= now) return null;
  if (new Date(row.absolute_expires_at) <= now) return null;

  // Slide the idle window on use; the absolute cap never slides.
  await db.query(
    `update sessions
        set last_seen_at = now(), idle_expires_at = now() + ($2 || ' milliseconds')::interval
      where id = $1`,
    [sessionId, IDLE_TIMEOUT_MS],
  );

  return { id: row.id, sub: row.sub, username: row.username };
}

/** Create a session row + its cookie value for a known user. */
export async function createSession(userId: number): Promise<string> {
  const db = await getDb();
  const sessionId = randomUUID();
  await db.query(
    `insert into sessions (id, user_id, idle_expires_at, absolute_expires_at)
     values ($1, $2, now() + ($3 || ' milliseconds')::interval, now() + ($4 || ' milliseconds')::interval)`,
    [sessionId, userId, IDLE_TIMEOUT_MS, ABSOLUTE_TIMEOUT_MS],
  );
  return sessionId;
}

/** Delete the session row(s) — revoke invalidates live sessions, not just bindings. */
export async function deleteSession(sessionId: string | null): Promise<void> {
  if (!sessionId) return;
  const db = await getDb();
  await db.query("delete from sessions where id = $1", [sessionId]);
}

/** Delete every session for a user — "disconnect" must kill all live cookies. */
export async function deleteUserSessions(userId: number): Promise<void> {
  const db = await getDb();
  await db.query("delete from sessions where user_id = $1", [userId]);
}

/**
 * Map an authenticated user to the write-path author shape. Clan/initials are
 * display-only; identity comes from the users row, never from the client.
 */
export function authorFromUser(user: AuthUser): PostAuthor {
  return { userId: user.id, author: user.username, clan: "", initials: "" };
}

/**
 * Is `sub` an operator (authorized to approve/decline ads and read the
 * moderation queue)? Fail closed: returns false for anyone not on the
 * `operators` table. This is the AUTHORIZATION gate — "are you allowed to do
 * this" — distinct from authentication ("are you really you"). Callers must
 * 403 (with zero rows served) when it returns false.
 */
export async function isOperator(sub: string): Promise<boolean> {
  const db = await getDb();
  const r = await db.query<{ n: string }>(
    `select sub from operators where sub = $1`,
    [sub],
  );
  return r.rows.length > 0;
}

/**
 * TEST-ONLY session mint for the operator authorization tests. Returns a
 * session id whose owner is recorded as an operator. Throws unless
 * NODE_ENV === "test", so this fixture can never be reached from a running
 * app — the exact backdoor path cobra flagged (authorization bugs hide in
 * test harnesses, the one code path everyone trusts and nobody gates).
 */
export async function mintOperatorSessionForTest(sub: string, username: string): Promise<string> {
  if (process.env.NODE_ENV !== "test") {
    throw new Error(
      "mintOperatorSessionForTest is a TEST-ONLY helper; refusing outside NODE_ENV=test",
    );
  }
  const db = await getDb();
  await db.query(
    `insert into users (sub, username) values ($1, $2)
     on conflict (sub) do update set username = excluded.username`,
    [sub, username],
  );
  const user = await db.query<{ id: number }>(
    `select id from users where sub = $1`,
    [sub],
  );
  await db.query(
    `insert into operators (sub) values ($1) on conflict (sub) do nothing`,
    [sub],
  );
  return createSession(user.rows[0].id);
}