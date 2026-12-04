/**
 * Request origin used to build redirects / links.
 *
 * Two concerns, deliberately split (review ruling):
 * - Redirects and links must follow the REQUEST's Host header (this preserves
 *   cookie-origin continuity: 127.0.0.1 vs localhost are different origins).
 * - But trusting Host blindly is an OPEN REDIRECT. So Host-derived origins are
 *   only accepted when the host is on the allowlist; anything unknown falls
 *   back to the canonical app origin. This is the single redirect-building
 *   source for the app.
 *
 * The OAuth redirect_uri is a SEPARATE fixed constant (registered with Roblox
 * byte-for-byte); it is deliberately NOT derived from any request.
 */

/** The one canonical dev origin. Single source for allowlist fallback. */
export const CANONICAL_ORIGIN =
  process.env.NEXT_PUBLIC_APP_ORIGIN ?? "http://127.0.0.1:3000";

/**
 * Allowed hostnames. A Host header whose hostname is outside this set is
 * never emitted. `isAllowedHost` compares the PARSED hostname, so a name that
 * merely contains an allowed name (`l2d.lol.evil.example`) does not pass.
 */
const ALLOWED_HOSTNAMES: ReadonlySet<string> = new Set([
  "127.0.0.1",
  "localhost",
  "::1",
  "l2d.lol",
  "www.l2d.lol",
]);

/** Loopback hosts may omit a port and inherit the canonical one. */
const LOOPBACK_HOSTNAMES: ReadonlySet<string> = new Set([
  "127.0.0.1",
  "localhost",
  "::1",
]);

/** Ports accepted on a public (non-loopback) allowed hostname. */
const PUBLIC_PORTS: ReadonlySet<string> = new Set(["", "443"]);

/** Parse the Host header strictly; reject anything malformed. */
export function parseHost(host: string): URL | null {
  try {
    return new URL(`http://${host}`);
  } catch {
    return null;
  }
}

/**
 * true if the host header names an allowed host. Parses the FULL authority
 * through URL (so `userinfo@host` shapes have a username/password that we
 * reject) and compares the normalized hostname — never a substring.
 */
export function isAllowedHost(host: string): boolean {
  const u = parseHost(host);
  if (!u) return false;
  if (u.username || u.password) return false; // "host@evil.example" shapes
  // Reject anything that smuggles a path, query, or fragment in as part of the
  // authority (e.g. "127.0.0.1#evil.example" parses the tail as a fragment).
  if (u.hash || u.search || (u.pathname && u.pathname !== "/")) return false;
  const name = u.hostname.replace(/^\[|\]$/g, ""); // strip IPv6 brackets
  if (!ALLOWED_HOSTNAMES.has(name)) return false;
  // A public hostname may only carry a default https port; a smuggled
  // "l2d.lol:8080" authority would emit an origin the registration never
  // covers. Loopback keeps its own port (dev runs on :3000).
  if (LOOPBACK_HOSTNAMES.has(name)) return true;
  return PUBLIC_PORTS.has(u.port);
}

/** Only http/https are accepted from x-forwarded-proto (attacker-supplied). */
function forwardProto(raw: string | null): string {
  if (raw === "http" || raw === "https") return raw;
  return "http";
}

/**
 * Origin to redirect to: the normalized, allowlisted authority from the
 * request's Host header — emitted via `u.host`, NEVER the raw header. Any
 * unknown, userinfo-bearing, or malformed host falls back to the canonical
 * origin. This is the single redirect-building source for the app.
 */
export function requestOrigin(request: Request): string {
  const host = request.headers.get("host");
  const proto = forwardProto(request.headers.get("x-forwarded-proto"));
  // Validate the RAW header (so "#evil.example" / userinfo tails are seen and
  // rejected), but emit the NORMALIZED authority so nothing smuggled survives.
  if (host && isAllowedHost(host)) {
    const u = parseHost(host);
    if (u) {
      // A legal-but-normalised loopback host (trailing dot "127.0.0.1.",
      // IPv4 shorthand "127.1" / "0x7f000001") parses with an EMPTY port.
      // Redirecting to port 80 is a dead link — inherit the canonical origin's
      // port instead of defaulting to 80. Public hosts (l2d.lol) never inherit
      // a dev port: they emit their own authority.
      const canonical = new URL(CANONICAL_ORIGIN);
      const port = LOOPBACK_HOSTNAMES.has(u.hostname.replace(/^\[|\]$/g, ""))
        ? u.port !== ""
          ? u.port
          : canonical.port
        : u.port;
      const hostPart = u.hostname + (port ? `:${port}` : "");
      return `${proto}://${hostPart}`;
    }
  }
  return CANONICAL_ORIGIN;
}

/**
 * Secure-cookie flag for the resolved origin: true exactly when we emit an
 * https origin. On http dev an https-only cookie is dropped by the browser and
 * the OAuth state/session round trip fails silently.
 */
export function isSecureOrigin(request: Request): boolean {
  return requestOrigin(request).startsWith("https://");
}

export function isSameOriginPost(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  return request.method === "POST" && (!site || site === "same-origin") &&
    request.headers.get("origin") === new URL(requestOrigin(request)).origin;
}