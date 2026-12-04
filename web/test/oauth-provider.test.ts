import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { test } from "node:test";
import { authorizeUrl, verifyIdToken } from "../lib/auth-provider.ts";

const clientId = "test-client";
const nonce = "test-nonce";
process.env.ROBLOX_OAUTH_CLIENT_ID = clientId;

test("authorization requests the nonce required by ID token verification", () => {
  const url = new URL(authorizeUrl("test-state", nonce));
  assert.equal(url.searchParams.get("state"), "test-state");
  assert.equal(url.searchParams.get("nonce"), nonce);
});

test("accepts a valid Roblox-shaped ES256 token and rejects invalid claims and signatures", async (t) => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = { ...publicKey.export({ format: "jwk" }), kid: "test-key", alg: "ES256" };
  t.mock.method(globalThis, "fetch", async () => Response.json({ keys: [jwk] }));
  const encode = (data: object) => Buffer.from(JSON.stringify(data)).toString("base64url");
  const token = (claims = {}, alg = "ES256") => {
    const input = `${encode({ alg, kid: jwk.kid })}.${encode({
      iss: "https://apis.roblox.com/oauth/", aud: clientId, sub: "12345",
      nonce, exp: Math.floor(Date.now() / 1000) + 60, ...claims,
    })}`;
    const signature = sign("sha256", Buffer.from(input), { key: privateKey, dsaEncoding: "ieee-p1363" });
    return `${input}.${signature.toString("base64url")}`;
  };
  assert.equal((await verifyIdToken(token(), nonce)).sub, "12345");
  await assert.rejects(verifyIdToken(token({ iss: "https://apis.roblox.com" }), nonce), /issuer/);
  await assert.rejects(verifyIdToken(token({ aud: "another-client" }), nonce), /audience/);
  await assert.rejects(verifyIdToken(token({ exp: 1 }), nonce), /expired/);
  await assert.rejects(verifyIdToken(token(), "another-nonce"), /nonce/);
  await assert.rejects(verifyIdToken(token({}, "none"), nonce), /algorithm/);
  await assert.rejects(verifyIdToken(token().replace(/\.[^.]+$/, `.${Buffer.alloc(64).toString("base64url")}`), nonce), /signature/);
});
