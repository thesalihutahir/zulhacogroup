import test from "node:test";
import assert from "node:assert/strict";
import { matchInvoice, ngPhone, receivingAccount, splitName } from "../lib/core/pay-account.js";
import { channelsFor, ownAccountOn, windowLabel, windowMethods } from "../lib/core/pay-methods.js";
import { askedFor, ourFee, paidInFull } from "../lib/core/paystack-amount.js";

test("names and phones the way Paystack wants them", () => {
  assert.deepEqual(splitName("Aisha Bello Musa"), { first: "Aisha", last: "Bello Musa" });
  assert.deepEqual(splitName(" Aisha "), { first: "Aisha", last: "Customer" });
  assert.deepEqual(splitName(null), { first: "Zulhaco", last: "Customer" });
  for (const p of ["08031234567", "+234 803 123 4567", "2348031234567", "8031234567", "+234 0803 123 4567"])
    assert.equal(ngPhone(p), "+2348031234567", p);
  for (const p of ["", null, "12345", "+44 7700 900123"]) assert.equal(ngPhone(p), "");
});

test("a transfer finds the invoice it pays", () => {
  const a = { id: "a", owed: 20000 },
    b = { id: "b", owed: 50000 };
  assert.deepEqual(matchInvoice(50000, [a, b], "a"), { id: "b", part: false }); // the exact amount wins
  assert.deepEqual(matchInvoice(20000, [a, { id: "c", owed: 20000 }], "c"), { id: "c", part: false });
  assert.deepEqual(matchInvoice(15000, [a, b], "b"), { id: "b", part: true });
  assert.deepEqual(matchInvoice(15000, [a]), { id: "a", part: true });
  assert.deepEqual(matchInvoice(20500, [a]), { id: "a", part: false, extra: 500 });
  assert.equal(matchInvoice(15000, [a, b]).why, "several");
  assert.equal(matchInvoice(20000, [a, { id: "c", owed: 20000 }]).why, "several");
  assert.equal(matchInvoice(15000, []).why, "none");
});

test("the fee on an own account number comes out of our money (figures from a real Paystack test transfer)", () => {
  const d = { channel: "dedicated_nuban", amount: 500000, requested_amount: 495000, fees: 5000, currency: "NGN" };
  assert.equal(askedFor(d), 500000);
  assert.equal(ourFee(d), 5000);
  assert.equal(paidInFull(500000, d), true);
  assert.equal(receivingAccount({ ...d, metadata: { receiver_account_number: "123" } }), "123");
  assert.equal(receivingAccount({ channel: "card", metadata: { receiver_account_number: "123" } }), "");
});

test("the own number replaces Paystack's dearer transfer, on invoices only", () => {
  const s = { payments: { methods: { transfer: true, ussd: true, card: true, account: true } } };
  assert.equal(ownAccountOn(s), true);
  assert.equal(windowMethods(s).transfer, false);
  assert.equal(windowLabel(windowMethods(s)), "Card or USSD");
  assert.equal(ownAccountOn(s, "donation"), false);
  assert.equal(windowMethods(s, "donation").transfer, true);
  assert.equal(ownAccountOn({ payments: { ...s.payments, useSubaccounts: true } }), false);
  assert.equal(ownAccountOn({}), false);
  assert.equal(windowLabel(windowMethods({})), "Card, transfer or USSD");
});

test("OPay and Google Pay join Paystack's window when switched on", () => {
  const w = (methods) => windowMethods({ payments: { methods } });
  const m = w({ account: true, bank: true, googlePay: true });
  assert.deepEqual(channelsFor(m), ["card", "google_pay", "bank", "ussd"]);
  assert.equal(windowLabel(m), "Card, Google Pay, OPay or USSD");
  assert.deepEqual(channelsFor(w({ card: false, googlePay: true, transfer: false })), ["ussd"]); // never without cards
  assert.equal(windowLabel(w({ card: false, ussd: false, transfer: false })), "");
});
