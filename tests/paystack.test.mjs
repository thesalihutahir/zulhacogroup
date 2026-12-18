import test from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import { verifyPaystackWebhook, parseSignature } from "../lib/core/paystack-sig.js";

const raw = JSON.stringify({ event: "charge.success", data: { reference: "ZGI-x", amount: 500000 } });
const whsec = "whsec_test_secret",
  sk = "sk_test_abc";
const sign = (t, body = raw, key = whsec) => crypto.createHmac("sha512", key).update(`${t}.${body}`).digest("hex");

test("new Paystack-Signature: valid, any of several v1 values, tolerance and tampering", () => {
  const now = 1_760_270_400_000,
    t = now / 1000;
  const ok = verifyPaystackWebhook({ raw, signature: `t=${t},v1=whk_a1:${sign(t)}`, webhookSecret: whsec, now });
  assert.equal(ok.ok, true);
  assert.equal(ok.scheme, "v1");
  assert.ok(
    verifyPaystackWebhook({
      raw,
      signature: `t=${t},v1=whk_old:${"0".repeat(128)},v1=whk_new:${sign(t)}`,
      webhookSecret: whsec,
      now,
    }).ok
  ); // key rotation
  assert.ok(
    !verifyPaystackWebhook({ raw, signature: `t=${t},v1=whk_a1:${sign(t)}`, webhookSecret: whsec, now: now + 301_000 })
      .ok
  ); // too old
  assert.ok(
    !verifyPaystackWebhook({
      raw: raw.replace("500000", "5000000"),
      signature: `t=${t},v1=whk_a1:${sign(t)}`,
      webhookSecret: whsec,
      now,
    }).ok
  ); // body changed
  assert.ok(
    !verifyPaystackWebhook({ raw, signature: `t=${t + 1},v1=whk_a1:${sign(t)}`, webhookSecret: whsec, now }).ok
  ); // time changed
  assert.ok(!verifyPaystackWebhook({ raw, signature: "garbage", webhookSecret: whsec, now }).ok);
  assert.deepEqual(parseSignature("t=5,v1=whk_x:ab"), { t: 5, v1: ["ab"] });
});
test("legacy x-paystack-signature still works; no signature is refused", () => {
  const legacy = crypto.createHmac("sha512", sk).update(raw).digest("hex");
  assert.equal(verifyPaystackWebhook({ raw, legacySignature: legacy, secretKey: sk }).scheme, "legacy");
  assert.ok(!verifyPaystackWebhook({ raw, legacySignature: legacy, secretKey: "sk_test_other" }).ok);
  assert.ok(!verifyPaystackWebhook({ raw, secretKey: sk }).ok);
  // a forged new-style header cannot pass by falling back to a missing legacy one
  assert.ok(
    !verifyPaystackWebhook({
      raw,
      signature: `t=1,v1=whk:${"a".repeat(128)}`,
      webhookSecret: whsec,
      secretKey: sk,
      now: 1000,
    }).ok
  );
});
