/**
 * Content-safe URL validation for ad target/image sinks.
 *
 * An attacker-controlled ad row is rendered as an `href`/`src` on every
 * thread page — the same untrusted-input-to-trusted-sink shape as a Host
 * header reaching a `Location`. The rule is identical to the redirect
 * doctrine: parse the raw value, validate the parse, and EMIT THE PARSE (the
 * normalized `u.href`), never the raw string.
 *
 * Allowlist `https:` only. This rejects `javascript:` (stored XSS), `data:`
 * (its neighbour), `http:` (mixed content / MITM-able), and unknown schemes
 * — because an unknown or scheme-relative `//evil.example` value parses with
 * a scheme the app did not intend, and we reject on any of those.
 */
const ALLOWED_SCHEME = "https:";

function parseHttpsOnly(raw: string, what: string): string {
  const input = raw.trim();
  if (input.length === 0) {
    throw new Error(`${what}: empty url`);
  }
  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    throw new Error(`${what}: unparseable url "${raw}"`);
  }
  if (parsed.protocol !== ALLOWED_SCHEME) {
    throw new Error(
      `${what}: only https:// is allowed (got "${parsed.protocol}//")`,
    );
  }
  if (parsed.username || parsed.password) {
    throw new Error(`${what}: userinfo is not allowed`);
  }
  // The value stored and rendered is the parsed, normalized href — never raw.
  return parsed.href;
}

/** Normalize + validate an ad's `target_url`; returns the parsed https href. */
export function normalizeAdTargetUrl(raw: string): string {
  return parseHttpsOnly(raw, "target_url");
}

/** Normalize + validate an ad's `image_src`; returns the parsed https href. */
export function normalizeAdImageSrc(raw: string): string {
  return parseHttpsOnly(raw, "image_src");
}
