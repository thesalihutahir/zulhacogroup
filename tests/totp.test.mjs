import test from "node:test";
import assert from "node:assert/strict";
import * as T from "../lib/core/totp.js";

const SECRET = T.base32Encode(new TextEncoder().encode("12345678901234567890")); // RFC 6238 test secret
test("base32 round trip", () => {
  assert.equal(SECRET, "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  assert.equal(new TextDecoder().decode(T.base32Decode(SECRET)), "12345678901234567890");
  const s = T.generateSecret();
  assert.equal(T.base32Encode(T.base32Decode(s)), s);
});
test("matches the RFC 6238 test vectors (SHA-1, 8 digits)", async () => {
  for (const [t, code] of [
    [59, "94287082"],
    [1111111109, "07081804"],
    [1111111111, "14050471"],
    [1234567890, "89005924"],
    [2000000000, "69279037"],
  ])
    assert.equal(await T.hotp(SECRET, Math.floor(t / 30), 8), code);
});
test("six-digit codes verify within one step of drift only", async () => {
  const ms = 1234567890000,
    step = T.stepOf(ms),
    code = await T.hotp(SECRET, step);
  assert.equal(await T.verifyTotp(SECRET, code, { ms }), step);
  assert.equal(await T.verifyTotp(SECRET, code, { ms: ms + 30000 }), step); // one step late
  assert.equal(await T.verifyTotp(SECRET, code, { ms: ms + 120000 }), null); // too old
  assert.equal(await T.verifyTotp(SECRET, "12345", { ms }), null);
  assert.equal(await T.verifyTotp(SECRET, "abcdef", { ms }), null);
});
test("a code cannot be used twice", async () => {
  const ms = 1234567890000,
    step = T.stepOf(ms),
    code = await T.hotp(SECRET, step);
  assert.equal(await T.verifyTotp(SECRET, code, { ms, afterStep: step }), null);
});
test("recovery codes are unique, well-formed and normalise from typing", async () => {
  const codes = T.recoveryCodes(8);
  assert.equal(new Set(codes).size, 8);
  assert.ok(codes.every((c) => /^[A-Z2-9]{5}-[A-Z2-9]{5}$/.test(c)));
  assert.equal(T.normalizeRecovery(codes[0].toLowerCase().replace("-", " ")), codes[0]);
  assert.equal((await T.sha256Hex("a")).length, 64);
});
test("policy: off, executives and all", () => {
  const ceo = { assignments: [{ roleId: "ceo" }] },
    staff = { assignments: [{ roleId: "staff" }] };
  assert.equal(T.requiresMfa("off", ceo), false);
  assert.equal(T.requiresMfa("executives", ceo), true);
  assert.equal(T.requiresMfa("executives", staff), false);
  assert.equal(T.requiresMfa("executives", { protected: true, assignments: [] }), true);
  assert.equal(T.requiresMfa("all", staff), true);
});
test("otpauth link carries the secret and issuer", () => {
  const u = T.otpauthUri("Zulhaco Group", "a@b.com", SECRET);
  assert.ok(u.startsWith("otpauth://totp/Zulhaco%20Group:a%40b.com?secret="));
  assert.ok(u.includes(`secret=${SECRET}`));
});
