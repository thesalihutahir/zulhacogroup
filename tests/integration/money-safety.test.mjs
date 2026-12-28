// Money must never move twice, never vanish from the books in silence, and never leave without two people.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle } from "./fake-firestore.mjs";

installFakeGoogle();
process.env.PAYSTACK_SECRET_KEY = "sk_test_payments";
process.env.PAYSTACK_TRANSFER_KEY = "sk_test_transfers";
const { db, snap } = await import("../../lib/firebase-admin.js");
const { loadBalances } = await import("../../lib/ledger.js");
const { issueInvoice, recordPayment } = await import("../../lib/finance.js");
const P = await import("../../lib/payroll.js");
const R = await import("../../lib/refunds.js");
const I = await import("../../lib/money-issues.js");
const PS = await import("../../lib/paystack.js");
const L = await import("../../lib/core/ledger.js");

// ---------- a pretend Paystack ----------
const google = globalThis.fetch;
const pay = {
  transfers: new Map(),
  refunds: new Map(),
  bulk: null,
  refundPost: null,
  verify: null,
  keys: [],
  sent: [],
};
const res = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(String(url?.url || url));
  if (u.host !== "api.paystack.co") return google(url, opts);
  const body = opts.body ? JSON.parse(opts.body) : null;
  pay.keys.push([u.pathname, opts.headers.Authorization]);
  if (u.pathname === "/balance") return res(200, { status: true, data: [{ currency: "NGN", balance: 1e12 }] });
  if (u.pathname === "/transferrecipient") return res(200, { status: true, data: { recipient_code: "RCP_1" } });
  if (u.pathname === "/transfer/bulk") {
    pay.sent.push(body.transfers.map((t) => t.reference));
    return pay.bulk(body.transfers);
  }
  if (u.pathname.startsWith("/transfer/verify/")) {
    if (pay.verify) return pay.verify();
    const t = pay.transfers.get(u.pathname.split("/").pop());
    return t ? res(200, { status: true, data: t }) : res(404, { status: false, message: "Transfer not found" });
  }
  if (u.pathname === "/refund" && opts.method === "POST") return pay.refundPost(body);
  if (u.pathname === "/refund") {
    const r = pay.refunds.get(u.searchParams.get("reference"));
    return res(200, { status: true, data: r ? [r] : [] });
  }
  throw new Error(`unexpected Paystack call ${u.pathname}`);
};
const accept = (ts) => {
  for (const t of ts) pay.transfers.set(t.reference, { reference: t.reference, amount: t.amount, status: "pending" });
  return res(200, { status: true, data: [] });
};

const bal = async (code) =>
  (await loadBalances()).filter((x) => x.account === code).reduce((s, x) => s + x.debit - x.credit, 0);
const balanced = async () => {
  const t = L.trialBalance(await loadBalances());
  assert.equal(t.debit, t.credit);
};
const run = async (id) => snap(await db().collection("payrollRuns").doc(id).get());
const line = async (id, uid) => (await run(id)).lines.find((l) => l.uid === uid);
async function makeRun(id, uids = ["ada", "ben"]) {
  const lines = uids.map((uid) =>
    P.buildLine(
      { uid, basic: 1000, bank: { bankCode: "058", accountNumber: "0123456789" } },
      { name: uid, assignments: [{ roleId: "staff", divisions: ["prints"] }] },
      P.DEFAULT_PAYROLL_CONFIG
    )
  );
  await db().collection("payrollRuns").doc(id).set({ label: id, month: "2026-05", status: "approved", lines });
  const r = await run(id);
  await P.postApproval(r, "t");
  return r;
}

test("sending money never falls back to the website's payment key", async () => {
  const k = process.env.PAYSTACK_TRANSFER_KEY;
  delete process.env.PAYSTACK_TRANSFER_KEY;
  const r = await makeRun("nokey");
  assert.equal(PS.transferKey(), "");
  await assert.rejects(() => P.sendTransfers(r, "cfo"), /switched off/);
  assert.equal(pay.sent.length, 0);
  process.env.PAYSTACK_TRANSFER_KEY = k;
});

test("a transfer reference follows Paystack's rule and is the same on every retry", () => {
  const a = P.transferReference("2026-05-1", "AbC", 1);
  assert.match(a, /^[a-z0-9_-]{16,50}$/);
  assert.equal(a, P.transferReference("2026-05-1", "AbC", 1));
  assert.notEqual(a, P.transferReference("2026-05-1", "AbC", 2));
  assert.notEqual(a, P.transferReference("2026-05-1", "AbD", 1));
});

test("a lost answer is checked first and never paid twice", async () => {
  const r = await makeRun("lost");
  // Paystack takes the transfers, but its answer never reaches us
  pay.bulk = (ts) => {
    accept(ts);
    return res(502, {});
  };
  pay.sent = [];
  const out = await P.sendTransfers(r, "cfo");
  assert.deepEqual([out.queued, out.unclear], [0, ["ada", "ben"]]);
  assert.equal((await line("lost", "ada")).payStatus, "sending");
  await assert.rejects(() => P.markPaidByHand("lost", "ada", "", "cfo"), /paid twice/);
  // pressing pay again only asks Paystack what happened
  await assert.rejects(() => P.sendTransfers(r, "cfo"), /Nothing was sent again/);
  assert.equal(pay.sent.length, 1);
  assert.equal((await line("lost", "ada")).payStatus, "queued"); // initiated is not paid
  // no answer at all from the check: still nothing is sent
  pay.verify = () => res(500, {});
  await assert.rejects(() => P.sendTransfers(r, "cfo"), /Nothing was sent again/);
  pay.verify = null;
  assert.equal(pay.sent.length, 1);
  assert.ok(pay.keys.filter(([p]) => p.startsWith("/transfer")).every(([, a]) => a === "Bearer sk_test_transfers"));
});

test("a transfer Paystack never received is retried with the same reference; a failed one gets the next", async () => {
  const r = await makeRun("retry", ["ada"]);
  pay.sent = [];
  pay.bulk = () => res(503, {});
  await P.sendTransfers(r, "cfo");
  const first = (await line("retry", "ada")).transferRef;
  await P.checkTransfers("retry");
  assert.equal((await line("retry", "ada")).payStatus, "sending"); // too soon to call it lost
  const lines = (await run("retry")).lines.map((l) => ({ ...l, sentMs: Date.now() - 11 * 60000 }));
  await db().collection("payrollRuns").doc("retry").update({ lines });
  pay.bulk = accept;
  await P.sendTransfers(r, "cfo");
  assert.deepEqual(pay.sent, [[first], [first]]);
  // Paystack says for certain that it failed
  pay.transfers.get(first).status = "failed";
  assert.equal(await P.handleTransferEvent("transfer.failed", { reference: first }), "ok");
  await P.sendTransfers(r, "cfo");
  const second = (await line("retry", "ada")).transferRef;
  assert.notEqual(second, first);
  // a late message about the old try changes nothing
  await P.handleTransferEvent("transfer.failed", { reference: first });
  assert.equal((await line("retry", "ada")).payStatus, "queued");
  // the old try completing after all is raised for a person, not hidden
  await P.handleTransferEvent("transfer.success", { reference: first });
  assert.equal((await line("retry", "ada")).payStatus, "queued");
  assert.ok((await I.openIssues()).some((i) => i.id === `paid-twice-${first}`));
});

test("Paystack salaries leave the Paystack balance with their fee, and come back when reversed", async () => {
  const r = await makeRun("rev", ["ada"]);
  pay.bulk = accept;
  await P.sendTransfers(r, "cfo");
  const ref = (await line("rev", "ada")).transferRef,
    b1000 = await bal("1000"),
    b1020 = await bal("1020"),
    owed = await bal("2200");
  await P.handleTransferEvent("transfer.success", { reference: ref, fee_charged: 1000 });
  await P.handleTransferEvent("transfer.success", { reference: ref, fee_charged: 1000 });
  assert.equal((await run("rev")).status, "paid");
  assert.equal(await bal("1000"), b1000); // the bank was not touched
  assert.equal(await bal("1020"), b1020 - 100000 - 1000);
  assert.equal(await bal("2200"), owed + 100000);
  await P.handleTransferEvent("transfer.reversed", { reference: ref });
  assert.equal((await run("rev")).status, "paying");
  assert.equal(await bal("2200"), owed); // we owe the salary again
  await P.sendTransfers(r, "cfo");
  await P.handleTransferEvent("transfer.success", { reference: (await line("rev", "ada")).transferRef });
  assert.equal((await run("rev")).status, "paid");
  assert.equal(await bal("2200"), owed + 100000); // paid again, posted again
  await balanced();
});

test("money that moves while the books are closed is kept and posted later, not lost", async () => {
  const r = await makeRun("closed", ["ada"]);
  await P.sendTransfers(r, "cfo");
  const ref = (await line("closed", "ada")).transferRef,
    owed = await bal("2200");
  await db().collection("settings").doc("main").set({ ledgerLockedThrough: "2099-12" });
  await P.handleTransferEvent("transfer.success", { reference: ref, fee_charged: 2500 });
  assert.equal((await run("closed")).status, "paid");
  assert.equal(await bal("2200"), owed);
  const open = (await I.openIssues()).filter((i) => i.id.includes(ref) || i.id === "payroll-paid-closed-ada");
  assert.equal(open.length, 2);
  await assert.rejects(() => I.retryIssue(open[0].id, "cfo"), /closed/);
  await db().collection("settings").doc("main").set({ ledgerLockedThrough: "" });
  for (const i of open) await I.retryIssue(i.id, "cfo");
  await assert.rejects(() => I.retryIssue(open[0].id, "cfo"), /already been dealt with/);
  assert.equal(await bal("2200"), owed + 100000);
  await balanced();
});

const cfo = { uid: "cfo", name: "CFO", director: true, assignments: [{ roleId: "cfo", divisions: ["*"] }] },
  ceo = { uid: "ceo", name: "CEO", director: true, assignments: [{ roleId: "ceo", divisions: ["*"] }] },
  books = { uid: "fo", name: "Books", assignments: [{ roleId: "accountant", divisions: [] }] },
  desk = { uid: "fd", name: "Desk", assignments: [{ roleId: "staff", divisions: ["prints"] }] };
async function paidOrder(id, reference) {
  await db()
    .collection("orders")
    .doc(id)
    .set({ ref: id, requestId: id, division: "prints", total: 100, paid: 0, customer: { name: "Ada" } });
  const order = snap(await db().collection("orders").doc(id).get());
  const inv = await issueInvoice({
    staff: cfo,
    order,
    kind: "custom",
    items: [{ description: "x", qty: 1, unitPrice: 100 }],
  });
  await recordPayment({
    staff: cfo,
    orderId: id,
    invoiceId: inv.id,
    amount: 100,
    method: "paystack",
    reference,
    paymentId: `ps-${reference}`,
  });
  return `ps-${reference}`;
}

test("a refund needs two people and is sent once", async () => {
  const paymentId = await paidOrder("RF1", "ZGI-rf-1");
  await assert.rejects(() => R.requestRefund({ staff: desk, paymentId, reason: "no" }), /cannot ask/);
  let posts = 0;
  pay.refundPost = (b) => {
    posts++;
    pay.refunds.set(b.reference, { id: posts, reference: b.reference, amount: b.amount, status: "pending" });
    return res(200, { status: true, data: { id: posts } });
  };
  const a = await R.requestRefund({ staff: books, paymentId, amount: 40, reason: "Short" });
  await assert.rejects(() => R.requestRefund({ staff: books, paymentId, amount: 70, reason: "Too much" }), /up to ₦60/);
  assert.equal(posts, 0);
  await assert.rejects(() => R.approveRefund({ staff: books, id: a.id }), /Another person/);
  await assert.rejects(() => R.approveRefund({ staff: desk, id: a.id }), /cannot approve/);
  assert.equal((await R.approveRefund({ staff: ceo, id: a.id })).status, "pending");
  await assert.rejects(() => R.approveRefund({ staff: ceo, id: a.id }), /already been dealt with/);
  assert.equal(posts, 1);
  // two part refunds on one payment: each message closes its own
  const b = await R.requestRefund({ staff: books, paymentId, amount: 60, reason: "Rest" });
  await R.approveRefund({ staff: ceo, id: b.id });
  const evt = { transaction_reference: "ZGI-rf-1", refund_reference: b.id, amount: "6000" };
  assert.equal(await R.refundProcessed(evt), "ok");
  assert.equal(await R.refundProcessed(evt), "unknown");
  const st = async (id) => snap(await db().collection("refunds").doc(id).get());
  assert.equal((await st(a.id)).status, "pending");
  assert.equal(await R.refundProcessed({ transaction_reference: "ZGI-rf-1", amount: 4000 }), "ok");
  assert.equal((await st(a.id)).status, "processed");
  // one made in the Paystack dashboard is raised for a person
  await R.refundProcessed({ transaction_reference: "ZGI-rf-1", amount: 1234 });
  assert.ok((await I.openIssues()).some((i) => i.id.startsWith("refund-unknown-ZGI-rf-1")));
  await balanced();
});

test("a refund with no answer holds the amount until Paystack is asked", async () => {
  const paymentId = await paidOrder("RF2", "ZGI-rf-2");
  pay.refundPost = (b) => {
    pay.refunds.set(b.reference, { id: 9, reference: b.reference, amount: b.amount, status: "processed" });
    return res(504, {});
  };
  const a = await R.requestRefund({ staff: books, paymentId, reason: "All" });
  assert.equal((await R.approveRefund({ staff: ceo, id: a.id })).status, "unconfirmed");
  await assert.rejects(() => R.requestRefund({ staff: books, paymentId, reason: "Again" }), /up to ₦0/);
  assert.equal(await R.checkRefund(a.id), "processed");
  assert.match(snap(await db().collection("refunds").doc(a.id).get()).creditNote, /^CN-/);
  // refused outright: no money moved, so it may be asked for again
  const p3 = await paidOrder("RF3", "ZGI-rf-3");
  pay.refundPost = () => res(400, { status: false, message: "Insufficient balance" });
  const c = await R.requestRefund({ staff: books, paymentId: p3, reason: "All" });
  assert.equal((await R.approveRefund({ staff: ceo, id: c.id })).status, "failed");
  const d = await R.requestRefund({ staff: books, paymentId: p3, reason: "Again" });
  await R.declineRefund({ staff: ceo, id: d.id });
  await assert.rejects(() => R.approveRefund({ staff: ceo, id: d.id }), /already been dealt with/);
});

test("a refunded deposit comes off customer deposits, not sales", async () => {
  const sales = await bal("4000"),
    dep = await bal("2100");
  await db().collection("orders").doc("RF4").set({ ref: "RF4", division: "prints", total: 100, paid: 0 });
  await recordPayment({
    staff: cfo,
    orderId: "RF4",
    amount: 50,
    method: "paystack",
    reference: "ZGI-rf-4",
    paymentId: "ps-ZGI-rf-4",
  });
  pay.refundPost = () => res(200, { status: true, data: { id: 4 } });
  const a = await R.requestRefund({ staff: books, paymentId: "ps-ZGI-rf-4", reason: "Cancelled" });
  await R.approveRefund({ staff: ceo, id: a.id });
  await R.refundProcessed({ refund_reference: a.id, transaction_reference: "ZGI-rf-4", amount: 5000 });
  assert.equal(await bal("4000"), sales);
  assert.equal(await bal("2100"), dep);
});

test("one bank reference pays once, however it is typed and even at the same moment", async () => {
  await db().collection("orders").doc("BR1").set({ ref: "BR1", division: "prints", total: 100, paid: 0 });
  const give = (reference, onceOnly = true) =>
    recordPayment({ staff: cfo, orderId: "BR1", amount: 20, method: "transfer", reference, onceOnly });
  const two = await Promise.allSettled([give("MP-2026 0001a"), give("mp20260001A")]);
  assert.deepEqual(two.map((r) => r.status).sort(), ["fulfilled", "rejected"]);
  assert.equal(two.find((r) => r.status === "rejected").reason.code, "reference_used");
  const paid = async () => snap(await db().collection("orders").doc("BR1").get()).paid;
  assert.equal(await paid(), 20);
  await give("MP20260001A", false); // a person confirmed that one transfer covers two payments
  await give("another");
  assert.equal(await paid(), 60);
  await balanced();
});
