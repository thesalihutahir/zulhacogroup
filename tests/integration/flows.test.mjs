import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle } from "./fake-firestore.mjs";

const fake = installFakeGoogle();
const { db, snap } = await import("../../lib/firebase-admin.js");
const { postJournal, reverseJournal, loadBalances } = await import("../../lib/ledger.js");
const { issueInvoice, recordPayment, nextNumber } = await import("../../lib/finance.js");
const P = await import("../../lib/payroll.js");
const M = await import("../../lib/mfa.js");
const N = await import("../../lib/notify.js");
const Priv = await import("../../lib/privacy.js");
const L = await import("../../lib/core/ledger.js");
const T = await import("../../lib/core/totp.js");
const PC = await import("../../lib/core/payroll.js");

const staff = { uid: "u1", name: "Test Staff", email: "t@x.com" };
const tb = async () => L.trialBalance(await loadBalances());
const bal = async (code, division) => {
  const r = (await loadBalances()).filter((x) => x.account === code && (!division || x.division === division));
  return r.reduce((s, x) => s + x.debit - x.credit, 0);
};

test("a journal posts once, updates balances, and can be reversed", async () => {
  const lines = L.invoiceIssue({ division: "prints", net: 100000, vat: 7500 });
  await postJournal({ id: "t-1", memo: "test", lines, by: "t" });
  await postJournal({ id: "t-1", memo: "test", lines, by: "t" }); // same event again: ignored
  assert.equal(await bal("1100", "prints"), 107500);
  const t = await tb();
  assert.equal(t.debit, t.credit);
  await assert.rejects(
    () =>
      postJournal({
        lines: [
          { account: "1010", debit: 100, credit: 0 },
          { account: "4000", debit: 0, credit: 99 },
        ],
      }),
    /equal/
  );
  await reverseJournal("t-1", "t", "undo");
  assert.equal(await bal("1100", "prints"), 0);
  await assert.rejects(() => reverseJournal("t-1", "t"), /already been reversed/);
  assert.equal((await db().collection("journals").doc("t-1").get()).data().reversed, true);
});

test("closed months refuse new postings", async () => {
  await db().collection("settings").doc("main").set({ ledgerLockedThrough: "2099-12" });
  await assert.rejects(
    () => postJournal({ date: Date.parse("2026-03-10T10:00:00Z"), lines: L.donationReceived({ amount: 1000 }) }),
    /closed through 2099-12/
  );
  await db().collection("settings").doc("main").set({ ledgerLockedThrough: "" });
  await postJournal({
    id: "t-open",
    date: Date.parse("2026-03-10T10:00:00Z"),
    lines: L.donationReceived({ amount: 1000 }),
  });
  assert.equal(await bal("2600"), -1000); // donations are held in the aid fund
});

test("invoice to payment: balances, statuses and over-payment protection", async () => {
  await db()
    .collection("orders")
    .doc("o1")
    .set({
      ref: "ZG-PR-2026-0001",
      requestId: "r1",
      division: "prints",
      divisionLabel: "Zulhaco Prints",
      total: 10000,
      paid: 0,
      customer: { name: "Ada" },
      customerEmail: "ada@x.com",
      quoteId: "q1",
    });
  const order = snap(await db().collection("orders").doc("o1").get());
  const inv = await issueInvoice({
    staff,
    order,
    kind: "full",
    items: [{ description: "Cards", qty: 2, unitPrice: 5000 }],
    dueDate: "2026-04-01",
    vatRate: 7.5,
  });
  assert.equal(inv.total, 10750);
  assert.match(inv.number, /^INV-\d{4}-0001$/);
  const before = await bal("1100", "prints");
  await recordPayment({ staff, orderId: "o1", invoiceId: inv.id, amount: 5000, method: "transfer" });
  let i = snap(await db().collection("invoices").doc(inv.id).get());
  assert.equal(i.status, "part_paid");
  assert.equal(i.paid, 5000);
  assert.equal(await bal("1100", "prints"), before - 500000);
  await assert.rejects(
    () => recordPayment({ staff, orderId: "o1", invoiceId: inv.id, amount: 6000, method: "cash" }),
    /more than the invoice/
  );
  await recordPayment({ staff, orderId: "o1", invoiceId: inv.id, amount: 5750, method: "cash" });
  i = snap(await db().collection("invoices").doc(inv.id).get());
  assert.equal(i.status, "paid");
  await assert.rejects(
    () => recordPayment({ staff, orderId: "o1", invoiceId: inv.id, amount: 1, method: "cash" }),
    /not open/
  );
  assert.equal(snap(await db().collection("orders").doc("o1").get()).paid, 10750);
  assert.equal(await bal("1050"), 575000); // the cash part
  await recordPayment({ staff, orderId: "o1", amount: 2000, method: "transfer" }); // no invoice: held as a customer deposit
  assert.equal(await bal("2100", "prints"), -200000);
  const t = await tb();
  assert.equal(t.debit, t.credit);
});

test("payments recorded at the same moment are both kept, and can never overpay together", async () => {
  await db()
    .collection("orders")
    .doc("o2")
    .set({
      ref: "ZG-PR-2026-0002",
      requestId: "r2",
      division: "prints",
      divisionLabel: "Zulhaco Prints",
      total: 3000,
      paid: 0,
      customer: { name: "Bola" },
      customerEmail: "b@x.com",
      quoteId: "q2",
    });
  const order = snap(await db().collection("orders").doc("o2").get());
  const inv = await issueInvoice({
    staff,
    order,
    kind: "custom",
    items: [{ description: "Banner", qty: 1, unitPrice: 3000 }],
  });
  const pay = (amount) => recordPayment({ staff, orderId: "o2", invoiceId: inv.id, amount, method: "cash" });
  // two cashiers record ₦1,000.10 and ₦999.95 at the same time: both land, nothing is lost, no float drift
  await Promise.all([pay(1000.1), pay(999.95)]);
  let i2 = snap(await db().collection("invoices").doc(inv.id).get());
  assert.equal(i2.paid, 2000.05);
  assert.equal(i2.status, "part_paid");
  assert.equal(snap(await db().collection("orders").doc("o2").get()).paid, 2000.05);
  // two payments that would each fit, but not together: exactly one succeeds
  const r = await Promise.allSettled([pay(999.95), pay(999.95)]);
  assert.equal(r.filter((x) => x.status === "fulfilled").length, 1);
  i2 = snap(await db().collection("invoices").doc(inv.id).get());
  assert.equal(i2.paid, 3000);
  assert.equal(i2.status, "paid");
  // the same online payment id twice is refused as a duplicate, and nothing is posted
  await db().collection("orders").doc("o2").update({ total: 6000 });
  const inv2 = await issueInvoice({
    staff,
    order,
    kind: "custom",
    items: [{ description: "Stand", qty: 1, unitPrice: 3000 }],
  });
  await recordPayment({ staff, orderId: "o2", invoiceId: inv2.id, amount: 100, method: "paystack", paymentId: "ps-X" });
  await assert.rejects(
    recordPayment({ staff, orderId: "o2", invoiceId: inv2.id, amount: 100, method: "paystack", paymentId: "ps-X" }),
    (e) => e.code === "duplicate"
  );
  assert.equal(snap(await db().collection("invoices").doc(inv2.id).get()).paid, 100);
  const t = await tb();
  assert.equal(t.debit, t.credit);
});

test("an online payment interrupted after it was applied is finished, not doubled, on the next check", async () => {
  const Pay = { ...(await import("../../lib/payments.js")), ...(await import("../../lib/refunds.js")) };
  await db()
    .collection("orders")
    .doc("o3")
    .set({
      ref: "ZG-PR-2026-0003",
      requestId: "r3",
      division: "prints",
      divisionLabel: "Zulhaco Prints",
      total: 5000,
      paid: 0,
      customer: { name: "Chi" },
      customerEmail: "c@x.com",
      quoteId: "q3",
    });
  const order = snap(await db().collection("orders").doc("o3").get());
  const inv = await issueInvoice({
    staff,
    order,
    kind: "custom",
    items: [{ description: "Cards", qty: 1, unitPrice: 5000 }],
  });
  const ref = await Pay.createAttempt({
    kind: "invoice",
    targetId: inv.id,
    number: inv.number,
    division: "prints",
    amountKobo: 500000,
    email: "c@x.com",
    method: "card",
  });
  // simulate a crash: the payment was recorded but the attempt was never marked
  await recordPayment({
    staff: { name: "Paystack" },
    orderId: "o3",
    invoiceId: inv.id,
    amount: 5000,
    method: "paystack",
    reference: ref,
    paymentId: `ps-${ref}`,
  });
  assert.equal((await Pay.getAttempt(ref)).status, "pending");
  assert.equal(await Pay.settle(ref, { status: "success", amount: 500000, currency: "NGN" }), "duplicate");
  assert.equal((await Pay.getAttempt(ref)).status, "success");
  assert.equal(snap(await db().collection("invoices").doc(inv.id).get()).paid, 5000);
});

test("document numbers count up", async () => {
  assert.equal(await nextNumber("CN"), `CN-${new Date().getUTCFullYear()}-0001`);
  assert.match(await nextNumber("CN"), /-0002$/);
});

test("payroll: approval posts balanced books, payslips follow, payments settle line by line", async () => {
  const config = {
    deductions: [
      {
        label: "Pension",
        kind: "percent",
        base: "basic",
        value: 8,
        side: "employee",
        category: "pension",
        reducesTax: true,
      },
      { label: "Pension (employer)", kind: "percent", base: "basic", value: 10, side: "employer", category: "pension" },
    ],
    taxBands: [{ upTo: null, rate: 10 }],
    taxLabel: "PAYE",
  };
  const mk = (uid, basic, division, allow = 10000) =>
    P.buildLine(
      {
        uid,
        basic,
        allowances: allow ? [{ label: "Transport", amount: allow }] : [],
        bank: { bankCode: "058", accountNumber: "0123456789", bankName: "GTB" },
      },
      { name: uid, email: `${uid}@x.com`, assignments: [{ roleId: "staff", divisions: [division] }] },
      config
    );
  const lines = [mk("a1", 100000, "prints"), mk("a2", 150000, "apparel"), mk("a3", 0, "aid", 0)];
  assert.equal(lines[2].payStatus, "skipped"); // nothing to pay this month
  const run = {
    id: "2026-03-1",
    label: "March 2026",
    month: "2026-03",
    status: "approved",
    lines,
    totals: PC.runTotals(lines),
  };
  await db().collection("payrollRuns").doc(run.id).set(run);
  await P.postApproval(run, "tester");
  await P.createPayslips(run);
  const gross = lines.reduce((s, l) => s + l.calc.gross, 0),
    net = lines.reduce((s, l) => s + l.calc.net, 0);
  assert.equal((await bal("6020")) + (await bal("6010")), gross);
  assert.equal(-(await bal("2200")), net);
  const t = await tb();
  assert.equal(t.debit, t.credit);
  assert.equal(snap(await db().collection("payslips").doc("2026-03-1_a1").get()).status, "approved");
  await P.updateRunLine(run.id, "a1", { payStatus: "paid", paidAt: Date.now() }, "tester");
  await P.updateRunLine(run.id, "a1", { payStatus: "paid", paidAt: Date.now() }, "tester"); // marked paid twice: one journal
  assert.equal((await db().collection("journals").doc(`payroll-paid-${run.id}-a1`).get()).exists, true);
  assert.equal(await bal("2200", "prints"), 0); // a1 owed nothing more
  assert.equal(snap(await db().collection("payrollRuns").doc(run.id).get()).status, "approved"); // others not paid yet
  assert.equal(snap(await db().collection("payslips").doc("2026-03-1_a1").get()).status, "paid");
  await db()
    .collection("payrollTransfers")
    .doc("zgp-ref-a2")
    .set({ runId: run.id, uid: "a2", amount: lines[1].calc.net });
  await P.handleTransferEvent("transfer.failed", { reference: "zgp-ref-a2", reason: "Account closed" });
  assert.equal(
    snap(await db().collection("payrollRuns").doc(run.id).get()).lines.find((l) => l.uid === "a2").payStatus,
    "failed"
  );
  await P.handleTransferEvent("transfer.success", { reference: "zgp-ref-a2" });
  assert.equal(await P.handleTransferEvent("transfer.success", { reference: "nope" }), "unknown");
  assert.equal(snap(await db().collection("payrollRuns").doc(run.id).get()).status, "paid"); // a3 had nothing to pay
  assert.equal(await bal("2200"), -lines[2].calc.net + 0); // only a3's (zero) remains
  const t2 = await tb();
  assert.equal(t2.debit, t2.credit);
});

test("two-factor: setup, one-time codes, recovery codes and lock-out", async () => {
  const secret = await M.startEnroll("m1");
  const first = await T.hotp(secret, T.stepOf());
  const codes = await M.confirmEnroll("m1", first);
  assert.equal(codes.length, 8);
  const sec = await M.getSecurity("m1");
  assert.equal(sec.enabled, true);
  assert.equal(sec.pendingEnc, undefined);
  assert.ok(!JSON.stringify(sec).includes(secret)); // stored encrypted
  assert.equal((await M.verifyChallenge("m1", { code: first })).ok, false); // the setup code cannot be replayed
  assert.equal((await M.verifyChallenge("m1", { code: await T.hotp(secret, T.stepOf() + 1) })).ok, true);
  assert.equal((await M.verifyChallenge("m1", { recovery: codes[0] })).ok, true);
  assert.equal((await M.verifyChallenge("m1", { recovery: codes[0] })).ok, false); // each recovery code works once
  // the failed recovery re-use above was failure no. 1 (a success resets the count), so the 5th failure is the 4th wrong code
  for (let i = 0; i < 3; i++) assert.equal((await M.verifyChallenge("m1", { code: "000000" })).locked, false);
  assert.equal((await M.verifyChallenge("m1", { code: "000000" })).locked, true); // fifth failure in a row locks
  assert.deepEqual(await M.verifyChallenge("m1", { recovery: codes[1] }), { ok: false, locked: true }); // even a right code is refused while locked
  assert.equal((await M.verifyChallenge("nobody", { code: "1" })).ok, true); // no 2FA set up: nothing to check
});

test("notifications reach people who hold the capability; the technical Super Admin gets no business alerts", async () => {
  await db()
    .collection("staff")
    .doc("s-sales")
    .set({
      email: "s@x.com",
      name: "Sales",
      active: true,
      assignments: [{ roleId: "sales_support", divisions: ["prints"] }],
    });
  await db()
    .collection("staff")
    .doc("s-off")
    .set({
      email: "o@x.com",
      name: "Off",
      active: false,
      assignments: [{ roleId: "sales_support", divisions: ["prints"] }],
    });
  await db()
    .collection("staff")
    .doc("s-mm")
    .set({
      email: "m@x.com",
      name: "MM",
      active: true,
      assignments: [{ roleId: "sales_support", divisions: ["multimedia"] }],
    });
  await N.notifyCapability("requests:edit", "prints", { title: "New request", href: "/admin" });
  const got = (await db().collection("inbox").get()).docs.map((d) => d.data().uid);
  assert.ok(got.includes("s-sales"));
  assert.ok(!got.includes("s-off"));
  assert.ok(!got.includes("s-mm"));
  const pUid = process.env.PROTECTED_SUPER_ADMIN_UID || "dRZsmvwKwPZLovISnxguOox4ziv2";
  assert.ok(!got.includes(pUid)); // not a business role
  await N.notifyCapability("system:view", null, { title: "Background job late", href: "/admin/system" });
  const got2 = (await db().collection("inbox").get()).docs.map((d) => d.data().uid);
  assert.ok(got2.includes(pUid)); // technical alerts do reach it
});

test("privacy: export gathers everything; erasure anonymises but keeps invoices", async () => {
  const e = "pat@x.com";
  await db().collection("customers").doc(e).set({ email: e, name: "Pat" });
  await db()
    .collection("requests")
    .doc("rq1")
    .set({ ref: "ZG-1", customerEmail: e, salt: "SECRET", contact: { name: "Pat", phone: "080", email: e } });
  await db()
    .collection("requests")
    .doc("rq1")
    .collection("messages")
    .add({ from: "customer", body: "my private note", authorName: "Pat", visibility: "customer" });
  await db()
    .collection("requests")
    .doc("rq1")
    .collection("messages")
    .add({ from: "staff", body: "internal", visibility: "internal" });
  await db()
    .collection("orders")
    .doc("po1")
    .set({ ref: "ZG-1", customerEmail: e, customer: { name: "Pat", phone: "080" }, total: 5 });
  await db()
    .collection("invoices")
    .doc("pi1")
    .set({ number: "INV-X", customerEmail: e, customer: { name: "Pat" }, total: 5 });
  await db().collection("donations").doc("pd1").set({ email: e, name: "Pat", amount: 10, status: "success" });
  const full = await Priv.collectCustomerData(e),
    mine = await Priv.collectCustomerData(e, { forCustomer: true });
  assert.equal(full.requests[0].messages.length, 2);
  assert.equal(mine.requests[0].messages.length, 1);
  assert.equal(full.requests[0].salt, undefined);
  const n = await Priv.eraseCustomer(e);
  assert.equal(n.requests, 1);
  assert.equal(n.orders, 1);
  assert.equal(n.donations, 1);
  assert.equal((await db().collection("customers").doc(e).get()).exists, false);
  const r = snap(await db().collection("requests").doc("rq1").get());
  assert.equal(r.contact.name, "Erased customer");
  assert.equal(r.customerEmail, null);
  const msgs = (await db().collection("requests").doc("rq1").collection("messages").get()).docs.map((d) => d.data());
  assert.ok(msgs.find((m) => m.from === "customer").body.startsWith("[removed"));
  assert.equal(msgs.find((m) => m.from === "staff").body, "internal");
  assert.equal(snap(await db().collection("invoices").doc("pi1").get()).customer.name, "Pat"); // accounting record kept
  assert.equal(snap(await db().collection("donations").doc("pd1").get()).email, null);
});

test("new online payments: settle exactly once, fee booked, mismatch held, donation recorded, refund posts a credit note", async () => {
  const Pay = { ...(await import("../../lib/payments.js")), ...(await import("../../lib/refunds.js")) };
  await db()
    .collection("orders")
    .doc("o9")
    .set({
      ref: "ZG-PR-2026-0009",
      requestId: "r9",
      division: "prints",
      divisionLabel: "Zulhaco Prints",
      total: 10000,
      paid: 0,
      customer: { name: "Ada" },
      customerEmail: "a@x.com",
    });
  const order = snap(await db().collection("orders").doc("o9").get());
  const inv = await issueInvoice({
    staff,
    order,
    kind: "custom",
    items: [{ description: "Flyers", qty: 1, unitPrice: 10000 }],
  });
  const ref = await Pay.createAttempt({
    kind: "invoice",
    targetId: inv.id,
    number: inv.number,
    division: "prints",
    amountKobo: 1000000,
    email: "a@x.com",
    method: "transfer",
  });
  assert.match(ref, /^ZGI-/);
  const before6160 = await bal("6160"),
    before1020 = await bal("1020", "prints");
  assert.equal(
    await Pay.settle(ref, {
      status: "success",
      amount: 1000000,
      currency: "NGN",
      channel: "bank_transfer",
      fees: 10000,
    }),
    "ok"
  );
  assert.equal(
    await Pay.settle(
      ref,
      { status: "success", amount: 1000000, currency: "NGN", channel: "bank_transfer", fees: 10000 },
      "verify"
    ),
    "duplicate"
  );
  assert.equal(snap(await db().collection("invoices").doc(inv.id).get()).status, "paid");
  assert.equal((await bal("6160")) - before6160, 10000); // Paystack fee is an expense
  assert.equal((await bal("1020", "prints")) - before1020, 1000000 - 10000); // clearing holds the net
  const t = await tb();
  assert.equal(t.debit, t.credit);
  // a second attempt for the same, now paid, invoice: money arrives but a person must decide
  const ref2 = await Pay.createAttempt({
    kind: "invoice",
    targetId: inv.id,
    number: inv.number,
    division: "prints",
    amountKobo: 1000000,
    email: "a@x.com",
    method: "card",
  });
  assert.equal(await Pay.settle(ref2, { status: "success", amount: 1000000 }), "review");
  assert.equal((await Pay.getAttempt(ref2)).status, "needs_review");
  const ref3 = await Pay.createAttempt({
    kind: "invoice",
    targetId: inv.id,
    number: inv.number,
    division: "prints",
    amountKobo: 500000,
    email: "a@x.com",
    method: "card",
  });
  assert.equal(await Pay.settle(ref3, { status: "success", amount: 400000, requested_amount: 400000 }), "mismatch");
  assert.equal(await Pay.settle("ZGI-nope-00000000", { status: "success", amount: 1 }), "unknown");
  // donation
  await db().collection("donations").doc("DON-1").set({ amount: 2500, email: "d@x.com", status: "pending", key: "k" });
  const dref = await Pay.createAttempt({
    kind: "donation",
    targetId: "DON-1",
    division: "aid",
    amountKobo: 250000,
    email: "d@x.com",
    method: "ussd",
  });
  assert.equal(await Pay.settle(dref, { status: "success", amount: 250000, channel: "ussd", fees: 0 }), "ok");
  assert.equal(snap(await db().collection("donations").doc("DON-1").get()).status, "success");
  // Paystack may tell us twice; the donor is thanked once
  await Pay.settle(dref, { status: "success", amount: 250000, channel: "ussd", fees: 0 });
  const thanks = await db().collection("notifications").where("event", "==", "donation.thanks").get();
  assert.deepEqual(
    thanks.docs.map((d) => d.data().to),
    [["d@x.com"]]
  );
  // refund completes: revenue and cash reversed, credit note numbered
  const pay = (await db().collection("payments").where("reference", "==", ref).get()).docs[0];
  await db().collection("refunds").doc("rf1").set({
    paymentId: pay.id,
    reference: ref,
    invoiceId: inv.id,
    amountKobo: 300000,
    reason: "Short delivery",
    status: "pending",
    requestedBy: "CFO",
  });
  const r4000 = await bal("4000", "prints");
  assert.equal(await Pay.refundProcessed({ transaction_reference: ref, amount: 300000 }), "ok");
  assert.equal(await Pay.refundProcessed({ transaction_reference: ref, amount: 300000 }), "unknown"); // once only
  assert.equal((await bal("4000", "prints")) - r4000, 300000);
  const rf = snap(await db().collection("refunds").doc("rf1").get());
  assert.equal(rf.status, "processed");
  assert.match(rf.creditNote, /^CN-/);
  const t2 = await tb();
  assert.equal(t2.debit, t2.credit);
});

test("online payment with Paystack's fee added on top for the customer: the invoice is paid, the fee is not ours", async () => {
  const Pay = await import("../../lib/payments.js");
  await db()
    .collection("orders")
    .doc("o10")
    .set({
      ref: "ZG-PR-2026-0010",
      requestId: "r10",
      division: "prints",
      divisionLabel: "Zulhaco Prints",
      total: 207600,
      paid: 0,
      customer: { name: "Ada" },
      customerEmail: "a@x.com",
    });
  const order = snap(await db().collection("orders").doc("o10").get());
  const inv = await issueInvoice({
    staff,
    order,
    kind: "custom",
    items: [{ description: "Banners", qty: 1, unitPrice: 207600 }],
  });
  const attempt = () =>
    Pay.createAttempt({
      kind: "invoice",
      targetId: inv.id,
      number: inv.number,
      division: "prints",
      amountKobo: 20760000,
      email: "a@x.com",
      method: "card",
    });
  // the two real test payments of 28 December, held as "wrong amount" by the old rule
  const charge = {
    status: "success",
    amount: 20960000,
    requested_amount: 20760000,
    fees: 200000,
    currency: "NGN",
    channel: "card",
  };
  const one = await attempt(),
    two = await attempt();
  for (const r of [one, two])
    await db().collection("paymentAttempts").doc(r).update({ status: "amount_mismatch", paidKobo: 20960000 });
  assert.equal(await Pay.heldPayment(inv.id), true);
  const fee0 = await bal("6160"),
    clearing0 = await bal("1020", "prints");
  const real = globalThis.fetch;
  globalThis.fetch = async (url, o) =>
    String(url).startsWith("https://api.paystack.co/transaction/verify/")
      ? new Response(JSON.stringify({ status: true, data: charge }), { status: 200 })
      : real(url, o);
  try {
    assert.equal((await Pay.checkAttempt(one)).status, "success");
    // the second one is real money for an invoice that is already paid: a person decides
    assert.equal((await Pay.checkAttempt(two)).status, "review");
    // a webhook that leaves out requested_amount: the full record is fetched
    const { requested_amount: _, ...short } = charge;
    assert.equal(await Pay.settle(two, short), "review");
  } finally {
    globalThis.fetch = real;
  }
  const paid = snap(await db().collection("invoices").doc(inv.id).get());
  assert.equal(paid.status, "paid");
  assert.equal(paid.paid, 207600);
  assert.equal((await bal("6160")) - fee0, 0);
  assert.equal((await bal("1020", "prints")) - clearing0, 20760000); // what Paystack will send to the bank
  const t = await tb();
  assert.equal(t.debit, t.credit);
});

test("idempotency: the same key gets the first answer and the action runs once", async () => {
  const { idempotent } = await import("../../lib/idempotency.js");
  let runs = 0;
  const h = idempotent(async () => {
    runs++;
    return new Response(JSON.stringify({ ok: true, n: runs }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }, "test");
  const req = () =>
    new Request("http://x/api/admin/requests/new", {
      method: "POST",
      headers: { "Idempotency-Key": "abcdef123456" },
      body: "{}",
    });
  const a = await (await h(req())).json(),
    b = await (await h(req())).json();
  assert.equal(runs, 1);
  assert.deepEqual(a, b);
  await h(
    new Request("http://x/api/admin/requests/new", {
      method: "POST",
      headers: { "Idempotency-Key": "zzzzzz999999" },
      body: "{}",
    })
  );
  assert.equal(runs, 2);
  // two copies of the same action arriving together: it runs once, the other is told it is in progress or replayed
  let slow = 0;
  const hs = idempotent(async () => {
    slow++;
    await new Promise((r) => setTimeout(r, 30));
    return new Response('{"ok":true}', { status: 200 });
  }, "test");
  const mk = () =>
    new Request("http://x/api/admin/payments", {
      method: "POST",
      headers: { "Idempotency-Key": "same-key-123" },
      body: "{}",
    });
  const [r1, r2] = await Promise.all([hs(mk()), hs(mk())]);
  assert.equal(slow, 1);
  assert.deepEqual([r1.status, r2.status].sort(), [200, 409]);
  // a failure releases the key so the same action can be retried
  let fails = 0;
  const hf = idempotent(async () => {
    fails++;
    return new Response("{}", { status: fails === 1 ? 500 : 200 });
  }, "test");
  const mf = () =>
    new Request("http://x/api/admin/payments", {
      method: "POST",
      headers: { "Idempotency-Key": "retry-key-123" },
      body: "{}",
    });
  assert.equal((await hf(mf())).status, 500);
  assert.equal((await hf(mf())).status, 200);
  assert.equal(fails, 2);
});
