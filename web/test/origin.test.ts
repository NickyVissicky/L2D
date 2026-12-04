/**
 * Request-origin allowlist tests (review ruling: host-derived BUT allowlisted,
 * never blind — an unknown Host header must not become an open redirect, and
 * userinfo/@-shapes must be rejected by parsing, never substring matching).
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { parseHost, isAllowedHost, requestOrigin, isSecureOrigin } from "../lib/origin.ts";

function req(host: string, proto: string | null = null): Request {
  const headers: Record<string, string> = { host };
  if (proto) headers["x-forwarded-proto"] = proto;
  return new Request("http://127.0.0.1:3000/p/75633686", { headers });
}

describe("host allowlist: legit dev hosts", () => {
  test("127.0.0.1 / localhost / ::1 (with and without port) are allowed", () => {
    for (const h of [
      "127.0.0.1:3000",
      "127.0.0.1",
      "localhost:3000",
      "localhost",
      "[::1]:3000",
    ]) {
      assert.equal(isAllowedHost(h), true, `expected ${h} allowed`);
    }
  });

  test("production hosts l2d.lol / www.l2d.lol are allowed", () => {
    for (const h of ["l2d.lol", "www.l2d.lol", "l2d.lol:443", "www.l2d.lol:443"]) {
      assert.equal(isAllowedHost(h), true, `expected ${h} allowed`);
    }
    // ...including through the full request-origin resolver, with https.
    assert.equal(requestOrigin(req("l2d.lol", "https")), "https://l2d.lol");
    assert.equal(requestOrigin(req("www.l2d.lol", "https")), "https://www.l2d.lol");
    // No protocol-relative or attacker-suffixed shape survives.
    assert.equal(requestOrigin(req("l2d.lol.evil.example", "https")), "http://127.0.0.1:3000");
  });

  test("public allowed hosts reject a smuggled non-default port", () => {
    for (const h of ["l2d.lol:8080", "www.l2d.lol:3000"]) {
      assert.equal(isAllowedHost(h), false, `expected ${h} rejected`);
    }
  });

  test("legit requests keep their own host (no localhost swap)", () => {
    assert.equal(requestOrigin(req("127.0.0.1:3000")), "http://127.0.0.1:3000");
    assert.equal(requestOrigin(req("localhost:3000")), "http://localhost:3000");
  });

  test("normalised loopback hosts keep the canonical port (no dead :80 link)", () => {
    // Trailing-dot and IPv4-shorthand hosts parse with an empty port; they must
    // inherit the canonical port rather than redirect to :80.
    for (const [host, expectHost] of [
      ["127.0.0.1.", "127.0.0.1:3000"],
      ["127.0.0.1", "127.0.0.1:3000"],
      ["0x7f000001", "127.0.0.1:3000"],
      ["127.1", "127.0.0.1:3000"],
      ["localhost", "localhost:3000"],
    ] as const) {
      assert.equal(
        requestOrigin(req(host)),
        `http://${expectHost}`,
        `expected ${host} to preserve canonical port, got ${requestOrigin(req(host))}`,
      );
    }
  });
});

describe("host allowlist: attacker shapes must never be echoed", () => {
  const EVIL_HOSTS = [
    "evil.example",
    "evil.example:3000",
    "127.0.0.1.evil.example",
    "localhost.evil.example",
    "l2d.lol.evil.example",
    "www.l2d.lol.evil.example",
    "evil.l2d.lol",
    "l2d.lol@evil.example",
    "l2d.lol:443@evil.example",
    "127.0.0.1:3000@evil.example", // userinfo walks the old split-":": "127.0.0.1"
    "evil.example:443@127.0.0.1", // reverse userinfo: hostname would parse as 127.0.0.1
    "user:pass@127.0.0.1", // any userinfo at all must reject
    "127.0.0.1:3000@evil.example:443@127.0.0.1",
    "127.0.0.1\\evil.example", // backslash
    "127.0.0.1#evil.example", // fragment
    "127.0.0.1..evil.example", // empty dot label
    "127.0.0.1。evil.example", // ideographic full stop (unicode dot)
    "ٱv¹١.ₓom", // confusable unicode host
  ] as const;

  test(`fuzz battery (${EVIL_HOSTS.length} shapes) is rejected`, () => {
    for (const h of EVIL_HOSTS) {
      assert.equal(
        isAllowedHost(h),
        false,
        `isAllowedHost must reject: ${JSON.stringify(h)}`,
      );
    }
  });

  test("the attacker host never appears in the emitted origin", () => {
    // Iterate only ASCII shapes — a non-ASCII header value (unicode-dot /
    // confusable) can't even exist as a real HTTP Host header; those are
    // covered by the isAllowedHost battery above.
    const headerShapes = EVIL_HOSTS.filter((h) => /^[\x20-\x7e]+$/.test(h));
    for (const h of headerShapes) {
      const loc = requestOrigin(req(h));
      assert.ok(
        !loc.includes("evil.example") && !loc.includes("ٱv¹١.ₓom"),
        `origin must not contain attacker host, got ${loc}`,
      );
    }
  });

  test("pure-unknown hosts fall back to the canonical origin", () => {
    // The fragment/port-smuggled shapes may legitimately resolve to a loopback
    // host once their attacker tail is parsed off; the pure-unknown hosts must
    // hit the canonical constant exactly.
    for (const h of [
      "evil.example",
      "evil.example:3000",
      "127.0.0.1.evil.example",
      "localhost.evil.example",
      "127.0.0.1:3000@evil.example",
      "evil.example:443@127.0.0.1",
      "user:pass@127.0.0.1",
      "127.0.0.1:3000@evil.example:443@127.0.0.1",
      "127.0.0.1\\evil.example",
    ]) {
      const loc = requestOrigin(req(h));
      assert.equal(
        loc,
        "http://127.0.0.1:3000",
        `must fall back to canonical for ${h}, got ${loc}`,
      );
      assert.ok(
        !loc.includes("evil.example"),
        `no attacker host for ${h}, got ${loc}`,
      );
    }
  });
});

describe("host allowlist: scheme forwarding is constrained", () => {
  test("only http/https are honored from x-forwarded-proto", () => {
    assert.equal(
      requestOrigin(req("127.0.0.1:3000", "https")),
      "https://127.0.0.1:3000",
    );
    assert.equal(
      requestOrigin(req("127.0.0.1:3000", "http")),
      "http://127.0.0.1:3000",
    );
    // attacker-supplied junk schemes default to http, not echoed.
    assert.equal(
      requestOrigin(req("127.0.0.1:3000", "javascript:alert(1)")),
      "http://127.0.0.1:3000",
    );
    assert.equal(requestOrigin(req("127.0.0.1:3000", null)), "http://127.0.0.1:3000");
  });
});

describe("host allowlist: parser shape checks", () => {
  test("parseHost normalizes a legit authority", () => {
    const u = parseHost("127.0.0.1:3000");
    assert.ok(u);
    assert.equal(u.host, "127.0.0.1:3000");
  });

  test("parseHost surfaces userinfo so the caller can reject it", () => {
    const u = parseHost("127.0.0.1:3000@evil.example");
    assert.ok(u);
    assert.ok(u.username.length > 0 || u.password.length > 0, "userinfo must be visible");
    assert.equal(u.hostname, "evil.example");
  });
});

describe("secure-cookie flag follows the emitted origin", () => {
  test("https request origin ⇒ secure cookies, plain http dev ⇒ not secure", () => {
    assert.equal(isSecureOrigin(req("l2d.lol", "https")), true);
    assert.equal(isSecureOrigin(req("www.l2d.lol", "https")), true);
    assert.equal(isSecureOrigin(req("127.0.0.1:3000", "http")), false);
    assert.equal(isSecureOrigin(req("127.0.0.1:3000")), false);
    // Unknown host falls back to the canonical (http dev) origin.
    assert.equal(isSecureOrigin(req("evil.example", "https")), false);
  });
});
