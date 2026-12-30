// Moniepoint alerts: only signed ones are kept, once each, and nothing else in the database changes.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { installFakeGoogle } from "./fake-firestore.mjs";

installFakeGoogle();
const { db } = await import("../../lib/firebase-admin.js");
const { POST } = await import("../../app/api/moniepoint/webhook/route.js");
const { loadAlerts } = await import("../../lib/moniepoint.js");
const { normalizeStaff } = await import("../../lib/core/roles.js");

const SECRET = "made-up-secret";
const body = JSON.stringify({
  eventType: "V1_TRANSFER_TRANSACTION",
  data: { amount: 10000, transactionStatus: "COMPLETED", metaData: '{"customerName":"ADA TEST"}' },
});
// Signed here step by step, as Moniepoint's guide describes it.
const sign = (id, ts, raw, key = SECRET) =>
  crypto.createHmac("sha256", key).update([id, ts, raw].join("__")).digest("base64");
const send = async (id, raw = body, signature = sign(id, "1785837355210", raw)) =>
  (
    await POST(
      new Request("http://x/api/moniepoint/webhook", {
        method: "POST",
        body: raw,
        headers: {
          "moniepoint-webhook-id": id,
          "moniepoint-webhook-timestamp": "1785837355210",
          ...(signature ? { "moniepoint-webhook-signature": signature } : {}),
        },
      })
    )
  ).status;
const kept = async () => (await db().collection("moniepointAlerts").get()).docs.length;
const person = (roleId, divisions = []) =>
  normalizeStaff(roleId, { email: "a@x.com", name: "A", active: true, assignments: [{ roleId, divisions }] }, null);

test("before the secret is set, Moniepoint is asked to send it again later", async () => {
  delete process.env.MONIEPOINT_WEBHOOK_SECRET;
  assert.equal(await send("a"), 503);
  assert.equal(await kept(), 0);
});

test("a forged, changed or unsigned alert is refused and not kept", async () => {
  process.env.MONIEPOINT_WEBHOOK_SECRET = SECRET;
  assert.equal(await send("a", body, sign("a", "1785837355210", body, "wrong")), 401);
  assert.equal(await send("a", body.replace("10000", "90000"), sign("a", "1785837355210", body)), 401);
  assert.equal(await send("b", body, sign("a", "1785837355210", body)), 401);
  assert.equal(await send("a", body, ""), 401);
  assert.equal(await kept(), 0);
});

test("a signed alert is kept once, also when the secret was pasted with a space", async () => {
  process.env.MONIEPOINT_WEBHOOK_SECRET = ` ${SECRET}\n`;
  assert.equal(await send("a/1"), 200);
  assert.equal(await send("a/1"), 200);
  assert.equal(await kept(), 1);
  assert.equal(await send("c", "not json"), 200);
  assert.equal(await kept(), 2);
  for (const c of ["payments", "journals", "bankLines", "invoices"])
    assert.equal((await db().collection(c).get()).docs.length, 0, c);
});

test("only people who match the bank can read them", async () => {
  assert.equal(await loadAlerts(person("sales_support", ["prints"])), null);
  const d = await loadAlerts(person("cfo"));
  assert.equal(d.ready, true);
  assert.equal(d.rows.length, 2);
  assert.ok(d.rows.some((r) => r.type === "V1_TRANSFER_TRANSACTION" && r.text.includes('"customerName": "ADA TEST"')));
});
