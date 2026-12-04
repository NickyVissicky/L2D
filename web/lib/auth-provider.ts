/**
 * Roblox OAuth 2.0 provider (confidential client).
 *
 * Credentials come from web/.env (ROBLOX_OAUTH_CLIENT_ID + _CLIENT_SECRET) —
 * gitignored, never bundled to the client. We have a client SECRET, so this
 * is the confidential authorization-code flow: client_secret at the token
 * exchange (no PKCE needed, though state is still used for CSRF).
 *
 * Security doctrine applied (the same parse-validate-emit shape, for tokens):
 *   - `state` is a short-lived httpOnly cookie, consumed once on callback
 *     (a replayable state is itself CSRF).
 *   - The id_token is VERIFIED against Roblox's JWKS (fetch oauth/v1/certs,
 *     check signature + iss/aud/nonce/exp) — DECODE IS NOT VERIFY. The
 *     unverified payload is never trusted for identity.
 *   - Identity is keyed on `sub` (numeric Roblox UserId) from the VERIFIED
 *     id_token, never the username. Create/find the local user here.
 *
 * Endpoints (authoritative): https://apis.roblox.com/oauth/v1/authorize,
 * /token, /certs, /userinfo.
 */
import crypto from "node:crypto";
import { getDb } from "./db.ts";
import { createSession } from "./auth.ts";

export const ROBLOX_AUTHORIZE = "https://apis.roblox.com/oauth/v1/authorize";
export const ROBLOX_TOKEN = "https://apis.roblox.com/oauth/v1/token";
export const ROBLOX_CERTS = "https://apis.roblox.com/oauth/v1/certs";
export const ROBLOX_USERINFO = "https://apis.roblox.com/oauth/v1/userinfo";

/** OAuth state cookie — short-lived, httpOnly, consumed once on callback.
 * (Defined here, not on a route, because Next route modules may only export
 * handlers + config — an exported constant breaks the route type.) */
export const STATE_COOKIE = "l2d_oauth_state";
export const STATE_TTL_MS = 10 * 60 * 1000; // 10 min

// Must byte-for-byte match the redirect URI registered on developer.roblox.com.
export const REDIRECT_URI =
  process.env.ROBLOX_OAUTH_REDIRECT_URI ??
  "http://127.0.0.1:3000/api/auth/roblox/callback";

function clientId(): string {
  const id = process.env.ROBLOX_OAUTH_CLIENT_ID;
  if (!id) throw new Error("ROBLOX_OAUTH_CLIENT_ID is not set in web/.env");
  return id;
}

function clientSecret(): string {
  const s = process.env.ROBLOX_OAUTH_CLIENT_SECRET;
  if (!s) throw new Error("ROBLOX_OAUTH_CLIENT_SECRET is not set in web/.env");
  return s;
}

export function randomState(): string {
  return crypto.randomBytes(16).toString("hex");
}

/** Build the authorization redirect URL. Caller sets the state cookie. */
export function authorizeUrl(state: string): string {
  const u = new URL(ROBLOX_AUTHORIZE);
  u.searchParams.set("client_id", clientId());
  u.searchParams.set("redirect_uri", REDIRECT_URI);
  u.searchParams.set("scope", "openid profile");
  u.searchParams.set("response_type", "code");
  u.searchParams.set("state", state);
  return u.toString();
}

/**
 * Exchange an authorization code for tokens (confidential: client_secret in
 * the body). Returns the raw token response.
 */
export async function exchangeCode(code: string): Promise<{
  access_token: string;
  id_token: string;
  refresh_token?: string;
}> {
  const body = new URLSearchParams({
    code,
    grant_type: "authorization_code",
    client_id: clientId(),
    client_secret: clientSecret(),
  });
  const res = await fetch(ROBLOX_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`token exchange failed: ${res.status} ${text.slice(0, 200)}`);
  }
  return (await res.json()) as {
    access_token: string;
    id_token: string;
    refresh_token?: string;
  };
}

// ── id_token verification (JWKS) ──
// Node's WebCrypto KeyUsage type differs from the DOM global; pin to Node's.
type NodeKey = crypto.webcrypto.CryptoKey;
let cachedCerts: NodeKey[] | null = null;
let cachedCertsAt = 0;
const CERTS_TTL = 3600_000; // 1h

/** Fetch + cache Roblox's current signing keys as WebCrypto public keys. */
async function jwks(): Promise<NodeKey[]> {
  if (cachedCerts && Date.now() - cachedCertsAt < CERTS_TTL) return cachedCerts;
  const res = await fetch(ROBLOX_CERTS);
  if (!res.ok) throw new Error(`jwks fetch failed: ${res.status}`);
  const data = (await res.json()) as { keys?: Array<Record<string, string>> };
  const keys: NodeKey[] = [];
    for (const jwk of data.keys ?? []) {
      const key = (await crypto.subtle.importKey(
        "jwk",
        jwk as JsonWebKey,
        { name: "RSASSA-PKCS1-v1_5" },
        false,
        ["verify"],
      )) as NodeKey;
      keys.push(key);
    }
  cachedCerts = keys;
  cachedCertsAt = Date.now();
  return keys;
}

/**
 * Verify the id_token signature + core claims and return the decoded payload
 * (typed). Throws on any verification failure — the unverified token is never
 * trusted. `expectedNonce` is the state cookie from the authorize step.
 */
export async function verifyIdToken(
  idToken: string,
  expectedState: string,
): Promise<{
  sub: string;
  name?: string;
  preferred_username?: string;
  email?: string;
}> {
  const parts = idToken.split(".");
  if (parts.length !== 3) throw new Error("id_token is not a JWT");
  const header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
  const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as {
    sub?: string;
    aud?: string | string[];
    iss?: string;
    exp?: number;
    nonce?: string;
    name?: string;
    preferred_username?: string;
    email?: string;
  };

  // Verify signature against every trusted key until one matches.
  const data = Buffer.from(`${parts[0]}.${parts[1]}`, "utf8");
  const sig = Buffer.from(parts[2], "base64url");
  const keys = await jwks();
  let verified = false;
  for (const key of keys) {
    try {
      // Node's crypto.subtle.verify expects its own CryptoKey; the array
      // holds the same object cast to NodeKey, so cast back at the call site.
      const ok = await (crypto.subtle as unknown as {
        verify: (alg: string, k: NodeKey, sig: BufferSource, d: BufferSource) => Promise<boolean>;
      }).verify("RSASSA-PKCS1-v1_5", key, sig, data);
      if (ok) {
        verified = true;
        break;
      }
    } catch {
      /* try next key */
    }
  }
  if (!verified) throw new Error("id_token signature verification failed");

  // Doctrinal checks on the VERIFIED payload.
  if (payload.iss !== "https://apis.roblox.com") {
    throw new Error(`id_token bad issuer: ${payload.iss}`);
  }
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(clientId())) {
    throw new Error(`id_token audience does not match client id`);
  }
  if (!payload.exp || Date.now() / 1000 > payload.exp) {
    throw new Error("id_token expired");
  }
  if (payload.nonce !== expectedState) {
    throw new Error("id_token nonce does not match state");
  }
  if (!payload.sub) throw new Error("id_token missing subject (sub)");

  return {
    sub: payload.sub,
    name: payload.name,
    preferred_username: payload.preferred_username,
    email: payload.email,
  };
}

/**
 * Complete a sign-in: given the verified id_token payload, find-or-create the
 * local user keyed on the numeric Roblox `sub`, mint a session, return it.
 */
export async function finishLogin(payload: {
  sub: string;
  preferred_username?: string;
}): Promise<string> {
  const db = await getDb();
  const username = payload.preferred_username ?? `rbx_${payload.sub}`;
  const user = await db.query<{ id: number }>(
    `insert into users (sub, username) values ($1, $2)
     on conflict (sub) do update set username = excluded.username
     returning id`,
    [payload.sub, username],
  );
  return createSession(user.rows[0].id);
}