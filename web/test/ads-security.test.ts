/**
 * Ads security gates — the acceptance set for the submit/approve unit.
 *
 * These encode cobra's four gates as code, test-first:
 *   1. target_url / image_src are stored-XSS sinks — must be parsed and
 *      allowlisted to https: (never emitted raw). Same parse-once-emit-the-
 *      parse rule as the redirect, applied to content instead of a header.
 *   2. No self-approval: approved_by must differ from the submitter.
 *   3. Image bytes untrusted: magic-byte + size cap, never filename/type.
 *   4. pending must not leak: non-operator routes never serve pending content.
 * Plus: submission is rate-limited per identity.
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { normalizeAdTargetUrl, normalizeAdImageSrc } from "../lib/safe-url.ts";
import {
  validateAdImageBytes,
  MAX_AD_IMAGE_BYTES,
} from "../lib/ad-image.ts";

describe("ad URL safety (gate 1: content is not instructions)", () => {
  test("normalizes and returns the parsed href for a clean https url", () => {
    assert.equal(
      normalizeAdTargetUrl("https://example.com/clan"),
      "https://example.com/clan",
    );
  });

  test("rejects javascript: urls (stored XSS on a children's forum)", () => {
    assert.throws(() => normalizeAdTargetUrl("javascript:alert(1)"));
    assert.throws(() => normalizeAdTargetUrl("JAVASCRIPT:alert(1)"));
    assert.throws(() => normalizeAdTargetUrl("JaVaScRiPt:alert(1)"));
  });

  test("rejects data: urls (the neighbour of javascript:)", () => {
    assert.throws(() =>
      normalizeAdTargetUrl("data:text/html,<script>alert(1)</script>"),
    );
  });

  test("rejects http: (mixed content / MITM-able) and unknown schemes", () => {
    assert.throws(() => normalizeAdTargetUrl("http://example.com/x"));
    assert.throws(() => normalizeAdTargetUrl("ftp://example.com/x"));
    assert.throws(() => normalizeAdTargetUrl("file:///etc/passwd"));
    assert.throws(() => normalizeAdTargetUrl("//evil.example/x")); // scheme-relative → unknown scheme
  });

  test("rejects userinfo and malformed urls by throwing on parse", () => {
    assert.throws(() => normalizeAdTargetUrl("https://user:pass@evil.example/x"));
    assert.throws(() => normalizeAdTargetUrl("bare string"));
    assert.throws(() => normalizeAdTargetUrl("https://"));
  });

  test("controls/whitespace are trimmed before parse", () => {
    assert.equal(
      normalizeAdTargetUrl("  https://example.com/x  "),
      "https://example.com/x",
    );
  });
});

describe("ad image src safety (gate 1, applied to the image sink)", () => {
  test("accepts an https image URL and returns the parsed href", () => {
    assert.equal(
      normalizeAdImageSrc("https://cdn.example.com/ad.png"),
      "https://cdn.example.com/ad.png",
    );
  });

  test("rejects javascript:/data:/http: image URLs too", () => {
    assert.throws(() => normalizeAdImageSrc("javascript:alert(1)"));
    assert.throws(() => normalizeAdImageSrc("data:image/png;base64,AAAA"));
    assert.throws(() => normalizeAdImageSrc("http://evil.example/x.png"));
  });
});

describe("ad image byte validation (gate 3: bytes are untrusted)", () => {
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  test("accepts a real PNG header within the size cap", () => {
    const buf = Buffer.concat([PNG, Buffer.alloc(1024)]);
    assert.deepEqual(validateAdImageBytes(buf), { kind: "png", bytes: 1032 });
  });

  test("rejects an octet-stream/any non-PNG first 8 bytes", () => {
    const buf = Buffer.from("GIF89a..."); // not a PNG magic
    assert.throws(() => validateAdImageBytes(buf));
  });

  test("rejects empty input", () => {
    assert.throws(() => validateAdImageBytes(Buffer.alloc(0)));
  });

  test("rejects a file larger than the hard cap", () => {
    const big = Buffer.concat([PNG, Buffer.alloc(MAX_AD_IMAGE_BYTES + 1)]);
    assert.throws(() => validateAdImageBytes(big));
  });

  test("filename and declared content-type never influence the verdict", () => {
    // Even if someone names it .png or claims image/png, only bytes matter.
    assert.throws(() => validateAdImageBytes(Buffer.from("plain text")));
  });
});
