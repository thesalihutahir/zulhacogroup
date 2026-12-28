// A customer's own account number, from the pay page to the books, against a pretend Paystack.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { installFakeGoogle } from "./fake-firestore.mjs";

installFakeGoogle();
process.env.PAYSTACK_SECRET_KEY = "sk_test_payments";
process.env.LINK_SECRET ||= "a-link-secret-for-tests-only-0123456789";
const { db, snap } = await import("../../lib/firebase-admin.js");
const { trackKeyFor } = await import("../../lib/api.js");
const { issueInvoice } = await import("../../lib/finance.js");
const { loadBalances } = await import("../../lib/ledger.js");
const A = await import("../../lib/pay-accounts.js");
const start = await import("../../app/api/pay/start/route.js");
const status = await import("../../app/api/pay/status/route.js");
const hook = await import("../../app/api/paystack/webhook/route.js");

const google = globalThis.fetch;
const pay = { made: 0, tx: [], refuse: false };
const res = (s, body) => new Response(JSON.stringify(body), { status: s });
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(String(url?.url || url));
  if (u.host !== "api.paystack.co") return google(url, opts);
  const body = opts.body ? JSON.parse(opts.body) : null;
  if (u.pathname === "/customer") return res(200, { status: true, data: { id: 7, customer_code: "CUS_7" } });
  if (u.pathname === "/dedicated_account") {
    if (pay.refuse) return res(400, { status: false, message: "Dedicated NUBAN is not available for your business" });
    pay.made++;
    assert.deepEqual(
      [body.customer, body.preferred_bank, body.first_name, body.last_name, body.phone],
      ["CUS_7", "test-bank", "Aisha", "Bello", "+2348031234567"]
    );
    return res(200, {
      status: true,
      data: { account_number: "1238620962", account_name: "ZULHACO / AISHA BELLO", bank: { name: "Test Bank" } },
    });
  }
  if (u.pathname === "/transaction") return res(200, { status: true, data: pay.tx });
  throw new Error(`unexpected Paystack call ${u.pathname}`);
};
const bal = async (code) =>
  (await loadBalances()).filter((x) => x.account === code).reduce((s, x) => s + x.debit - x.credit, 0);
const transfer = (reference, amount, fees = Math.min(30000, amount / 100)) => ({
  status: "success",
  reference,
  amount,
  requested_amount: amount - fees,
  fees,
  currency: "NGN",
  channel: "dedicated_nuban",
  metadata: { receiver_account_number: "1238620962" },
  authorization: { channel: "dedicated_nuban", reusable: false },
  customer: { id: 7, email: "a@x.com" },
});
const webhook = async (data) => {
  const raw = JSON.stringify({ event: "charge.success", data });
  const sig = crypto.createHmac("sha512", process.env.PAYSTACK_SECRET_KEY).update(raw).digest("hex");
  return (
    await hook.POST(new Request("http://x/h", { method: "POST", body: raw, headers: { "x-paystack-signature": sig } }))
  ).status;
};
let n = 0;
async function bill(price, email = "a@x.com") {
  const id = `r${++n}`;
  await db()
    .collection("requests")
    .doc(id)
    .set({
      ref: `ZG-${n}`,
      key: `key${n}`,
      customerEmail: email,
      contact: { name: "Aisha Bello", phone: "0803 123 4567" },
    });
  const order = {
    id: `o${n}`,
    requestId: id,
    ref: `ZG-${n}`,
    division: "prints",
    divisionLabel: "Zulhaco Prints",
    customer: { name: "Aisha Bello" },
    customerEmail: email,
    total: price,
    paid: 0,
    status: "confirmed",
  };
  await db().collection("orders").doc(order.id).set(order);
  const inv = await issueInvoice({
    staff: { name: "T" },
    order,
    kind: "full",
    items: [{ description: "Banner", qty: 1, unitPrice: price }],
    vatRate: 0,
  });
  return { ...inv, k: trackKeyFor(snap(await db().collection("requests").doc(id).get())), orderId: order.id };
}
const read = async (c, id) => snap(await db().collection(c).doc(id).get());
const ask = async (inv) => {
  const r = await start.POST(
    new Request("http://x/s", {
      method: "POST",
      body: JSON.stringify({ kind: "invoice", number: inv.number, k: inv.k, method: "account" }),
    })
  );
  return { status: r.status, ...(await r.json()) };
};
const look = async (inv, since) =>
  (await status.GET(new Request(`http://x/s?invoice=${inv.number}&k=${inv.k}&since=${since}`))).json();
const on = (methods) => db().collection("settings").doc("main").set({ payments: { methods } }, { merge: true });

test("the number is made once, only when asked for, and only for the invoice's owner", async () => {
  const inv = await bill(20000);
  await on({ transfer: true, ussd: true, card: true, account: true });
  assert.equal((await ask({ ...inv, k: "wrong" })).status, 403);
  pay.refuse = true;
  assert.equal((await ask(inv)).status, 502);
  pay.refuse = false;
  const a = await ask(inv);
  assert.equal(a.status, 200);
  assert.equal(a.accountNumber, "1238620962");
  assert.equal(a.amountKobo, 2000000);
  assert.equal((await ask(inv)).accountNumber, "1238620962");
  assert.equal(pay.made, 1);

  // the money arrives: the page was waiting, the message comes twice, the books get it once with our ₦200 fee
  assert.equal((await look(inv, a.since)).status, "pending");
  const fee = await bal("6160"),
    held = await bal("1020");
  assert.equal(await webhook(transfer("T1", 2000000)), 200);
  assert.equal(await webhook(transfer("T1", 2000000)), 200);
  assert.deepEqual(await look(inv, a.since), { status: "success", amountKobo: 2000000, part: false });
  assert.equal((await read("invoices", inv.id)).status, "paid");
  assert.equal((await bal("6160")) - fee, 20000);
  assert.equal((await bal("1020")) - held, 1980000);
  assert.notEqual((await read("orders", inv.orderId)).status, "confirmed"); // the job has started
});

test("a missed message is found by asking Paystack", async () => {
  const inv = await bill(30000),
    a = await ask(inv);
  await db()
    .collection("payAccounts")
    .where("accountNumber", "==", "1238620962")
    .get()
    .then((s) => s.docs[0].ref.update({ lookedMs: 0 }));
  pay.tx = [transfer("T2", 3000000), { status: "success", reference: "C1", channel: "card", amount: 5 }];
  assert.equal((await look(inv, a.since)).status, "success");
  const inv2 = await bill(31000);
  pay.tx = [transfer("T3", 3100000), transfer("T2", 3000000)];
  assert.equal(await A.sweepTransfers(), 1);
  assert.equal(await A.sweepTransfers(), 0);
  assert.equal((await read("invoices", inv2.id)).status, "paid");
  pay.tx = [];
});

test("too little is recorded but does not start the job; the rest does", async () => {
  const inv = await bill(40000);
  await ask(inv);
  await webhook(transfer("T4", 1000000));
  assert.equal((await read("invoices", inv.id)).status, "part_paid");
  assert.equal((await read("orders", inv.orderId)).status, "confirmed");
  await webhook(transfer("T5", 3000000));
  assert.equal((await read("invoices", inv.id)).status, "paid");
  assert.notEqual((await read("orders", inv.orderId)).status, "confirmed");
});

test("too much pays the bill and flags the extra", async () => {
  const inv = await bill(20350);
  await ask(inv);
  await webhook(transfer("T6", 2050000));
  assert.equal((await read("invoices", inv.id)).status, "paid");
  assert.equal((await read("invoices", inv.id)).paid, 20350);
  const i = await read("moneyIssues", "extra-T6");
  assert.match(i.detail, /₦150 extra/);
});

test("money that fits nothing waits for a person", async () => {
  assert.equal(await A.accountPayment(transfer("T7", 700000)), "review");
  assert.match((await read("paymentAttempts", "T7")).error, /no invoice waiting/);
  const lost = { ...transfer("T8", 700000), metadata: { receiver_account_number: "9999999999" } };
  assert.equal(await A.accountPayment(lost), "unknown"); // test mode is shared with our test site
  process.env.PAYSTACK_SECRET_KEY = "sk_live_payments";
  assert.equal(await A.accountPayment(lost), "review");
  process.env.PAYSTACK_SECRET_KEY = "sk_test_payments";
  assert.equal(await A.accountPayment({ ...transfer("T9", 1), channel: "card" }), "unknown");
});
