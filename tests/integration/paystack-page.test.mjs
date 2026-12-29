// The live Paystack screen, "Where the money is" and Transactions, against a pretend Paystack.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle } from "./fake-firestore.mjs";

installFakeGoogle();
process.env.PAYSTACK_SECRET_KEY = "sk_test_payments";
delete process.env.PAYSTACK_TRANSFER_KEY;
const { db } = await import("../../lib/firebase-admin.js");
const { postJournal } = await import("../../lib/ledger.js");
const { signSession } = await import("../../lib/jwt.js");
const { loadPaystack, loadWhere, loadRefund } = await import("../../lib/paystack-page.js");
const { loadMoneyPage, loadTransactions, loadAccount, bookedIn } = await import("../../lib/money-page.js");
const { requestRefund } = await import("../../lib/refunds.js");
const payments = await import("../../app/api/admin/payments/route.js");
const csv = await import("../../app/api/admin/transactions/route.js");

const google = globalThis.fetch;
const pay = { down: false, balance: 0, tx: [], settle: [], transfers: [] };
const res = (status, body) => new Response(JSON.stringify(body), { status });
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(String(url?.url || url));
  if (u.host !== "api.paystack.co") return google(url, opts);
  if (pay.down) return res(500, { status: false, message: "down" });
  const data = {
    "/balance": [{ currency: "NGN", balance: pay.balance }],
    "/transaction": pay.tx,
    "/settlement": pay.settle,
    "/transfer": pay.transfers,
  }[u.pathname];
  if (!data) throw new Error(`unexpected Paystack call ${u.pathname}`);
  return res(200, { status: true, data });
};
const staff = async (uid, roles, divisions = []) => {
  const s = {
    email: `${uid}@x.com`,
    name: uid,
    active: true,
    director: roles.some((r) => ["ceo", "cfo"].includes(r)),
    assignments: roles.map((roleId) => ({ roleId, divisions })),
    createdMs: 1,
  };
  await db().collection("staff").doc(uid).set(s);
  const { normalizeStaff } = await import("../../lib/core/roles.js");
  return normalizeStaff(uid, s, null);
};
const cfo = await staff("salihu", ["cfo", "coo"]),
  ceo = await staff("abdul", ["ceo", "cmo"]),
  desk = await staff("ada", ["sales_support"], ["prints"]);
const as = async (uid) =>
  (globalThis.__cookie = await signSession({ uid, email: `${uid}@x.com`, staff: true, mfa: "ok" }, 3600));
const send = async (body) => {
  const r = await payments.POST(new Request("http://x/api", { method: "POST", body: JSON.stringify(body) }), {});
  return { status: r.status, ...(await r.json()) };
};

await db()
  .collection("orders")
  .doc("o1")
  .set({ ref: "ZP-1", division: "prints", customer: { name: "Zainab Lawal" } });
await db()
  .collection("payments")
  .doc("ps-A")
  .set({ orderId: "o1", ref: "ZP-1", amount: 35000, method: "paystack", reference: "A", at: Date.now() });
await db().collection("paymentAttempts").doc("A").set({
  reference: "A",
  kind: "invoice",
  number: "INV-1",
  name: "Zainab Lawal",
  division: "prints",
  amountKobo: 3500000,
  feesKobo: 62500,
  channel: "card",
  status: "success",
  createdMs: Date.now(),
});
await postJournal({
  id: "p1",
  memo: "Payment ZP-1",
  source: { type: "payment", id: "ps-A", ref: "ZP-1", name: "=HYPERLINK(1)" },
  lines: [
    { account: "1020", debit: 3500000, credit: 0, division: "prints" },
    { account: "2100", debit: 0, credit: 3500000, division: "prints" },
  ],
  by: "Paystack",
});

test("the balance is Paystack's own, and the books are checked against it", async () => {
  pay.balance = 3500000;
  const d = await loadPaystack(cfo);
  assert.equal(d.balance.amount, 35000);
  assert.equal(d.test, true);
  assert.deepEqual(
    d.tabs.map((t) => t.id),
    ["in", "out", "bank"]
  );
  assert.equal(d.tabs[0].rows[0].title, "Zainab Lawal");
  assert.ok(!JSON.stringify(d).includes("sk_test"));
  const w = await loadWhere(cfo);
  assert.equal(w.compare.diff, 0);
  assert.match(w.places.find((p) => p.id === "1020").note, /^Live, today/);
  pay.balance = 3000000;
  const off = await loadWhere(cfo);
  assert.equal(off.compare.diff, -5000);
  assert.equal(off.places.find((p) => p.id === "1020").note, "Paystack says ₦30,000");
  assert.equal(off.total, 35000);
});

test("the money card warns when the total is under the level in Settings", async () => {
  const { forget } = await import("../../lib/memo.js");
  const low = async (lowMoneyBelow) => {
    await db().collection("settings").doc("main").set({ lowMoneyBelow }, { merge: true });
    forget("settings");
    return (await loadMoneyPage(cfo)).totals.low;
  };
  assert.equal(await low(0), null);
  assert.equal(await low(35000), null); // exactly at the level is not under it
  assert.equal(await low(50000.5), "Low: under ₦50,000.50");
  await low(0);
});

test("when Paystack is down the page still opens and says so", async () => {
  pay.down = true;
  const d = await loadPaystack(cfo);
  assert.ok(d.balance.error);
  assert.equal(d.silent, true);
  assert.equal(d.tabs[0].rows.length, 1);
  assert.equal(d.tabs[1].failed, true);
  assert.ok((await loadWhere(cfo)).compare.error);
  pay.down = false;
});

test("the Front Desk sees no company money", async () => {
  assert.equal(await loadWhere(desk), null);
  assert.equal(await loadTransactions(desk), null);
  assert.equal(await loadAccount(desk, "1000"), null);
  assert.equal(await loadRefund(desk, "ps-A"), null);
  const d = await loadPaystack(desk);
  assert.equal(d.balance, null);
  assert.deepEqual(
    d.tabs.map((t) => t.id),
    ["in"]
  );
  await as("ada");
  assert.equal((await csv.GET(new Request("http://x/api?kind="))).status, 403);
});

test("a payout goes into the books once, at Paystack's amount, only when Paystack has paid it", async () => {
  await as("salihu");
  pay.settle = [{ id: 9, status: "pending", total_amount: 1000000, settlement_date: new Date().toISOString() }];
  assert.equal((await send({ action: "confirmSettlement", id: "9" })).status, 400);
  assert.equal((await send({ action: "confirmSettlement", id: "10" })).status, 404);
  assert.equal(await bookedIn("1000"), 0);
  pay.settle[0] = { ...pay.settle[0], status: "success", effective_amount: 2000000 };
  assert.equal((await send({ action: "confirmSettlement", id: "9" })).status, 200);
  assert.equal((await send({ action: "confirmSettlement", id: "9" })).status, 400);
  assert.equal(await bookedIn("1000"), 20000);
  assert.equal(await bookedIn("1020"), 15000);
  assert.equal((await loadPaystack(cfo)).tabs[2].rows[0].status, "Paid");
  const a = await loadAccount(cfo, "1000");
  assert.deepEqual([a.balance, a.rows[0].text], [20000, "+₦20,000"]);
  assert.equal(await loadAccount(cfo, "1020"), null);
});

test("transactions download safely for a spreadsheet", async () => {
  const t = await loadTransactions(cfo);
  assert.equal(t.days[0].day, "Today");
  await as("salihu");
  const r = await csv.GET(new Request("http://x/api?kind=in"));
  const text = await r.text();
  assert.ok(text.includes(`"'=HYPERLINK(1)"`));
  assert.ok(!text.includes("Paystack payout"));
});

test("a refund names who else approves it, and never the person asking", async () => {
  const d = await loadRefund(cfo, "ps-A");
  assert.equal(d.payment.max, 35000);
  assert.equal(d.payment.back, "The same card");
  assert.deepEqual(d.approvers, ["abdul"]);
  await requestRefund({ staff: cfo, paymentId: "ps-A", amount: 5000, reason: "Paid too much" });
  assert.equal((await loadRefund(cfo, "ps-A")).payment.max, 30000);
  const mine = (await loadPaystack(cfo)).needs;
  // The CFO finishes their own (with a password); nobody else could "approve" it by asking themselves.
  assert.deepEqual(
    mine.flatMap((n) => n.actions.filter((a) => a.main).map((a) => [a.label, !!a.prove])),
    [["Refund now", true]]
  );
});
