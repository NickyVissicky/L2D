/**
 * CSRF double-submit token shared by the reply page, its POST handler, and
 * the middleware that mints the cookie.
 *
 * Design: the reply page render reads the cookie (minted by middleware when
 * absent) and embeds the same value as a hidden `csrf` field; the POST
 * handler requires cookie == field. A cross-site page cannot read the cookie
 * and cannot predict the token.
 */
export const CSRF_COOKIE = "l2d_csrf";
export const CSRF_FIELD = "csrf";

/** Issue a fresh CSRF token (crypto random hex). */
export function newCsrfValue(): string {
  const random = new Uint8Array(16);
  crypto.getRandomValues(random);
  return Array.from(random, (b) => b.toString(16).padStart(2, "0")).join("");
}
