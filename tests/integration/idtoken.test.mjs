import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { installFakeGoogle } from "./fake-firestore.mjs";

const fake = installFakeGoogle();
const { adminAuth } = await import("../../lib/firebase-admin.js");
const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
const mint = ({ key = fake.idPrivateKey, head = {}, claims = {} } = {}) => {
  const now = Math.floor(Date.now() / 1000),
    h = b64({ alg: "RS256", kid: "k1", typ: "JWT", ...head }),
    p = b64({
      aud: "test",
      iss: "https://securetoken.google.com/test",
      sub: "uid1",
      email: "a@x.com",
      iat: now - 5,
      exp: now + 3600,
      ...claims,
    });
  return `${h}.${p}.${crypto.sign("RSA-SHA256", Buffer.from(`${h}.${p}`), key).toString("base64url")}`;
};

test("a genuine Firebase token is accepted", async () => {
  const u = await adminAuth().verifyIdToken(mint());
  assert.equal(u.uid, "uid1");
  assert.equal(u.email, "a@x.com");
});
test("forged, expired or misdirected tokens are all refused", async () => {
  const other = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey,
    now = Math.floor(Date.now() / 1000);
  for (const [name, t] of [
    ["signed with the wrong key", mint({ key: other })],
    ["wrong project", mint({ claims: { aud: "someone-else" } })],
    ["wrong issuer", mint({ claims: { iss: "https://securetoken.google.com/other" } })],
    ["expired", mint({ claims: { exp: now - 10 } })],
    ["issued in the future", mint({ claims: { iat: now + 3600 } })],
    ["no subject", mint({ claims: { sub: "" } })],
    ["unknown key id", mint({ head: { kid: "zzz" } })],
    [
      "unsigned (alg none)",
      `${b64({ alg: "none", typ: "JWT" })}.${b64({ aud: "test", iss: "https://securetoken.google.com/test", sub: "uid1", exp: now + 99, iat: now })}.`,
    ],
    ["algorithm swapped to HS256", mint({ head: { alg: "HS256" } })],
    [
      "payload tampered after signing",
      (() => {
        const [h, , s] = mint().split(".");
        return `${h}.${b64({ aud: "test", iss: "https://securetoken.google.com/test", sub: "admin", exp: now + 99, iat: now })}.${s}`;
      })(),
    ],
    ["garbage", "a.b"],
    ["empty", ""],
  ])
    await assert.rejects(() => adminAuth().verifyIdToken(t), undefined, `should refuse: ${name}`);
});
