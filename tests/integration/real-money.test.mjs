// Clearing the test data before launch: what Paystack's live account knows stays, everything else goes.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle } from "./fake-firestore.mjs";

installFakeGoogle();
process.env.PAYSTACK_SECRET_KEY = "sk_live_payments";
process.env.CLEAR_SETTLE_MS = "0";
process.env.PAYSTACK_TRANSFER_KEY = "rk_live_sending";
const { db } = await import("../../lib/firebase-admin.js");
const { postJournal, loadBalances } = await import("../../lib/ledger.js");
const { preview, clearAll } = await import("../../lib/testdata.js");
const { clearingNow } = await import("../../lib/clearing.js");
const { createAttempt, settle } = await import("../../lib/payments.js");
const { realMoney } = await import("../../lib/real-money.js");
const L = await import("../../lib/core/ledger.js");

const google = globalThis.fetch;
const res = (status, body) => new Response(JSON.stringify(body), { status });
const pay = { down: false };
const deleted = [];
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(String(url?.url || url));
  if (u.pathname.endsWith("accounts:batchGet"))
    return res(200, {
      users: [
        { localId: "real", email: "Real@x.com" },
        { localId: "fake", email: "fake@x.com" },
      ],
    });
  if (u.pathname.endsWith("accounts:batchDelete")) {
    deleted.push(...JSON.parse(opts.body).localIds);
    return res(200, {});
  }
  if (u.host === "storage.googleapis.com") return res(204, null);
  if (u.host !== "api.paystack.co") return google(url, opts);
  if (pay.down) return res(500, { status: false, message: "down" });
  // 100 rows on the first page: the second page must be read as well.
  const data = {
    "/transaction":
      u.searchParams.get("page") === "1"
        ? Array.from({ length: 100 }, (_, i) => ({ reference: `elsewhere-${i}` }))
        : [
            { reference: "R1", status: "success" },
            { reference: "R3", status: "reversed" }, // paid, then refunded in full
            { reference: "T1", status: "abandoned" },
          ],
    "/transfer": [{ reference: "zgt-real" }],
    "/settlement": [{ id: 77 }],
  }[u.pathname];
  return res(200, { status: true, data });
};

const set = (c, id, x) => db().collection(c).doc(id).set(x);
const ids = async (c) => (await db().collection(c).get()).docs.map((d) => d.id).sort();
const customer = (email) => ({ customer: { email } });
for (const [n, email, ref] of [
  ["1", "real@x.com", "R1"],
  ["2", "fake@x.com", "T1"],
]) {
  await set("requests", `r${n}`, { customerEmail: email });
  await set("requests/" + `r${n}` + "/messages", "m", { text: "hi" });
  await set("quotes", `q${n}`, { requestId: `r${n}` });
  await set("orders", `o${n}`, { requestId: `r${n}`, ...customer(email) });
  await set("invoices", `i${n}`, { orderId: `o${n}`, ...customer(email) });
  await set("payments", `ps-${ref}`, { orderId: `o${n}`, invoiceId: `i${n}`, reference: ref, method: "paystack" });
  await set("paymentAttempts", ref, { kind: "invoice", targetId: `i${n}`, email });
  await set("customers", email, { email });
  await set("payAccounts", `a${n}`, { email, mode: n === "1" ? "live" : "test" });
  const post = (id, source, lines) => postJournal({ id, memo: id, source, lines, by: "x" });
  const amount = n === "1" ? 100000 : 900000;
  await post(
    `payment-ps-${ref}`,
    { type: "payment", id: `ps-${ref}` },
    L.customerPayment({ division: "prints", amount, method: "paystack", toDeposits: false })
  );
  await post(
    `fee-${ref}`,
    { type: "paystack_fee", id: ref },
    L.paymentFee({ division: "prints", amount: amount / 100 })
  );
  await post(
    `reverse-fee-${ref}`,
    { type: "reversal", id: `fee-${ref}` },
    L.reverseLines(L.paymentFee({ division: "prints", amount: amount / 100 }))
  );
}
await set("refunds", "zgr-1", { orderId: "o1", reference: "R1" });
await set("refunds", "zgr-2", { orderId: "o2", reference: "T1" });
await set("transfers", "zgt-real", { payee: "p1" });
await set("transfers", "zgt-test", { payee: "p2" });
await set("payees", "p1", {});
await set("payees", "p2", {});
await set("paystackSettlements", "77", {});
await set("counters", "INV-2026", { n: 2 });
await set("orders", "o3", customer("back@x.com"));
await set("invoices", "i3", { orderId: "o3", ...customer("back@x.com") });
await set("payments", "ps-R3", { orderId: "o3", invoiceId: "i3", reference: "R3", method: "paystack" });
await set("paymentAttempts", "R3", { kind: "invoice", targetId: "i3", email: "back@x.com" });
await set("refunds", "zgr-3", { orderId: "o3", reference: "R3", status: "processed" });
await set("tasks", "t", {});

test("nothing is cleared when Paystack cannot say what is real", async () => {
  pay.down = true;
  const p = await preview();
  assert.match(p.blocked, /could not confirm/);
  await assert.rejects(clearAll({ by: "x" }), /nothing was cleared/);
  process.env.PAYSTACK_TRANSFER_KEY = "rk_test_sending";
  await assert.rejects(clearAll({ by: "x" }), /Make both live/);
  process.env.PAYSTACK_TRANSFER_KEY = "rk_live_sending";
  pay.down = false;
  assert.equal((await ids("orders")).length, 3);
});

test("a live account number on record stops a clear made with test keys", async () => {
  process.env.PAYSTACK_SECRET_KEY = "sk_test_a";
  process.env.PAYSTACK_TRANSFER_KEY = "sk_test_b";
  await assert.rejects(clearAll({ by: "x" }), /live Paystack key back/);
  process.env.PAYSTACK_SECRET_KEY = "sk_live_payments";
  process.env.PAYSTACK_TRANSFER_KEY = "rk_live_sending";
});

test("no money moves while records are cleared, and a payment under way stops the clear", async () => {
  await set("system", "testdata", { clearingUntil: Date.now() + 60000 });
  await assert.rejects(
    createAttempt({ kind: "invoice", targetId: "i1", amountKobo: 100, email: "a@x.com" }),
    /cleared/
  );
  await assert.rejects(settle("R1", { status: "success" }), /cleared/);
  await assert.rejects(clearAll({ by: "x" }), /already being cleared/);
  await set("system", "testdata", { clearingUntil: 0 });
  await set("paymentAttempts", "NOW", { status: "pending", createdMs: Date.now() });
  await assert.rejects(clearAll({ by: "x" }), /last hour/);
  assert.equal(await clearingNow(), false, "a refused clear opens the site again");
  await set("paymentAttempts", "NOW", { status: "pending", createdMs: Date.now() - 7200000 });
});

test("the sending key alone also shows what is real", async () => {
  delete process.env.PAYSTACK_SECRET_KEY;
  assert.ok((await realMoney()).keep("transfers", "zgt-real"));
  process.env.PAYSTACK_SECRET_KEY = "sk_live_payments";
});

test("real money stays with its job, customer and books; the rest goes", async () => {
  const p = await preview();
  assert.equal(p.blocked, "");
  assert.ok(p.real > 0);
  assert.equal(p.accounts, 1);
  await clearAll({ by: "x" });
  for (const [c, want] of [
    ["requests", ["r1"]],
    ["quotes", ["q1"]],
    ["orders", ["o1", "o3"]],
    ["invoices", ["i1", "i3"]],
    ["payments", ["ps-R1", "ps-R3"]],
    ["paymentAttempts", ["R1", "R3"]],
    ["refunds", ["zgr-1", "zgr-3"]],
    ["customers", ["real@x.com"]],
    ["payAccounts", ["a1"]],
    ["transfers", ["zgt-real"]],
    ["payees", ["p1"]],
    ["paystackSettlements", ["77"]],
    ["counters", ["INV-2026"]],
    ["journals", ["fee-R1", "payment-ps-R1", "reverse-fee-R1"]],
    ["tasks", []],
    ["requests/r1/messages", ["m"]],
    ["requests/r2/messages", []],
  ])
    assert.deepEqual(await ids(c), want, c);
  assert.deepEqual(deleted, ["fake"]);
  const rows = await loadBalances(),
    sum = (k) => rows.reduce((n, r) => n + r[k], 0);
  assert.equal(sum("debit"), 100000 + 1000 + 1000);
  assert.equal(sum("debit"), sum("credit"));
});

test("clearing again changes nothing that is real", async () => {
  await clearAll({ by: "x" });
  assert.deepEqual(await ids("orders"), ["o1", "o3"]);
  assert.equal(
    (await loadBalances()).reduce((n, r) => n + r.debit, 0),
    102000
  );
});
