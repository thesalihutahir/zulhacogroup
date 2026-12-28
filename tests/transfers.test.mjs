import test from "node:test";
import assert from "node:assert/strict";
import { sendFee, transferSteps } from "../lib/core/transfers.js";
import { guessSpend } from "../lib/core/spend.js";

test("Paystack's charge for sending, with the stamp duty from ₦10,000", () => {
  const naira = (v) => sendFee(v * 100).total / 100;
  assert.deepEqual([100, 5000, 5001, 9999, 10000, 50000, 50001].map(naira), [10, 10, 25, 25, 75, 75, 100]);
});
test("the kind of spending is guessed from the words, or left to the person", () => {
  assert.equal(guessSpend("Paper and ink"), "Materials and supplies");
  assert.ok(!guessSpend("zzz"));
});
test("a failed transfer never shows Received as done", () => {
  const t = { status: "failed", preparedBy: "H", createdMs: 1, sentMs: 2, approvals: [{ name: "S", at: 2 }], to: {} };
  assert.ok(!transferSteps(t).some((s) => /received/i.test(s.title) && s.state === "done"));
});
