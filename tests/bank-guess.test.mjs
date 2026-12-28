import test from "node:test";
import assert from "node:assert/strict";
import { fitsBank, guessBanks } from "../lib/core/bank-guess.js";

const banks = [
  ["011", "First Bank"],
  ["058", "GTBank"],
  ["999992", "OPay"],
  ["999991", "PalmPay"],
  ["301", "Jaiz"],
].map(([code, name]) => ({ code, name }));

test("the check digit follows the CBN's own example", () => {
  assert.equal(fitsBank("0000014579", "011"), true);
  assert.equal(fitsBank("0000014578", "011"), false);
  assert.equal(fitsBank("0000014579", "999992"), false, "a 6-digit code has no such rule");
});
test("likely banks, best first, and only ones Paystack lists", () => {
  assert.ok(guessBanks("0000014579", banks).some((b) => b.code === "011"));
  assert.deepEqual(
    guessBanks("8030000000", banks)
      .slice(0, 2)
      .map((b) => b.name),
    ["OPay", "PalmPay"]
  );
  const saved = [{ accountNumber: "8030000000", bankCode: "301" }];
  assert.equal(guessBanks("8030000000", banks, saved)[0].name, "Jaiz", "one we paid before comes first");
  assert.deepEqual(guessBanks("80300", banks), []);
});
