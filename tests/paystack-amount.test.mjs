import test from "node:test";
import assert from "node:assert/strict";
import { askedFor, ourFee, paidInFull } from "../lib/core/paystack-amount.js";

test("fee added on top for the customer: paid in full, and no fee comes out of our money", () => {
  const d = { amount: 20960000, requested_amount: 20760000, fees: 200000, currency: "NGN" };
  assert.equal(paidInFull(20760000, d), true);
  assert.equal(askedFor(d), 20760000);
  assert.equal(ourFee(d), 0);
  // rounding: ₦120,000 is charged as ₦121,928.94 and the fee can be a kobo either side
  assert.equal(paidInFull(12000000, { amount: 12192894, requested_amount: 12000000, fees: 192893 }), true);
  assert.equal(ourFee({ amount: 12192894, requested_amount: 12000000, fees: 192895 }), 0);
});

test("fee paid by us: paid in full, and the whole fee is ours", () => {
  const d = { amount: 1000000, requested_amount: 1000000, fees: 25000, currency: "NGN" };
  assert.equal(paidInFull(1000000, d), true);
  assert.equal(ourFee(d), 25000);
  assert.equal(ourFee({ amount: 1000000, fees: 25000 }), 25000);
});

test("wrong amounts are still held", () => {
  assert.equal(paidInFull(500000, { amount: 400000, requested_amount: 400000 }), false);
  assert.equal(paidInFull(500000, { amount: 400000, requested_amount: 500000 }), false); // paid less than asked
  assert.equal(paidInFull(500000, { amount: 600000, requested_amount: 600000 }), false);
  assert.equal(paidInFull(500000, { amount: 600000, requested_amount: 500000, fees: 17500 }), false); // more than the fee
  assert.equal(paidInFull(500000, { amount: 600000, fees: 100000 }), false); // no record of what we asked for
  assert.equal(paidInFull(500000, { amount: 500000, currency: "USD" }), false);
  assert.equal(paidInFull(500000, null), false);
});
