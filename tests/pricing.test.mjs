import test from "node:test";
import assert from "node:assert/strict";
import {
  price,
  roundUp,
  quoteLine,
  quoteLines,
  pricingRules,
  DEFAULT_PRICING_RULES,
  tierStep,
  depositDue,
  overrideNeeded,
} from "../lib/core/pricing.js";
import { overrideStatus, strictest, spendStep, evaluateSpend } from "../lib/core/approvals.js";

const jotter = {
  name: "Branded jotter (A5)",
  materialPerUnit: 400,
  labourPerUnit: 50,
  setupCost: 0,
  overheadPct: 10,
  profitPct: 40,
  marketPerUnit: 700,
  minQty: 50,
  options: [{ label: "Gold foil logo", costPerUnit: 120 }],
};

test("the directors' jotter check: job cost ₦48,500 gives ₦69,500 under the draft rules", () => {
  const item = { name: "Jotter", materialPerUnit: 485, labourPerUnit: 0 }; // no own % : the rules apply
  const p = price(item, 100);
  assert.equal(p.direct, 48500);
  assert.equal(p.overheadPct, 10);
  assert.equal(p.profitPct, 30);
  assert.equal(p.total, 69500); // 48,500 × 1.1 × 1.3 = 69,355, rounded up to the next ₦500
  assert.equal(p.unitPrice, 695);
  assert.equal(p.floor, 60625); // job cost + 25%
  assert.equal(p.deposit, 48650); // 70% before any supplier is paid
});

test("an item's own percentages win over the rules", () => {
  const p = price(jotter, 100);
  assert.equal(p.cost, 49500);
  assert.equal(p.total, 69500); // 69,300 rounded up to ₦500
  assert.equal(p.unitPrice, 695);
  assert.deepEqual(p.warnings, []);
});

test("rules can be changed: saved values win, empty ones keep the default", () => {
  const r = pricingRules({ profitPct: 50, roundTotalTo: "", unitRoundTo: 1 });
  assert.equal(r.profitPct, 50);
  assert.equal(r.roundTotalTo, 500);
  assert.equal("unitRoundTo" in r, false);
  const p = price({ materialPerUnit: 485 }, 100, { rules: { profitPct: 50 } });
  assert.equal(p.total, 80500); // 48,500 × 1.1 × 1.5 = 80,025
});

test("unit steps: ₦10 under 1,000, ₦50 under 10,000, then ₦100, when the total is not rounded", () => {
  assert.equal(tierStep(999), 10);
  assert.equal(tierStep(1000), 50);
  assert.equal(tierStep(25000), 100);
  const p = price({ materialPerUnit: 485 }, 100, { rules: { roundTotalTo: 0 } });
  assert.equal(p.unitPrice, 700); // 693.55 up to the next ₦10
  assert.equal(p.total, 70000);
});

test("urgent adds 20%, design is its own line with a ₦5,000 minimum", () => {
  const base = price({ name: "Flyer", materialPerUnit: 485 }, 100);
  const p = price({ name: "Flyer", materialPerUnit: 485 }, 100, { urgent: true, design: 3000 });
  assert.equal(p.total, roundUp(69355 * 1.2, 500));
  assert.ok(p.total > base.total);
  assert.equal(p.designFee, 5000);
  assert.equal(p.jobTotal, p.total + 5000);
  const ls = quoteLines({ name: "Flyer" }, p);
  assert.equal(ls.length, 2);
  assert.equal(ls[0].description, "Flyer, urgent (under 48 hours)");
  assert.deepEqual(ls[1], { description: "Design", qty: 1, unitPrice: 5000, listUnitPrice: 5000, floorUnitPrice: 5000 });
});

test("deposits: full payment under ₦50,000, otherwise 70%", () => {
  assert.equal(depositDue(45000), 45000);
  assert.equal(depositDue(100000), 70000);
  assert.equal(depositDue(0), 0);
  assert.equal(DEFAULT_PRICING_RULES.quoteValidDays, 7);
});

test("price cuts: below list needs a director, below the floor needs both and a reason", () => {
  const line = { unitPrice: 695, listUnitPrice: 695, floorUnitPrice: 606.25 };
  assert.equal(overrideNeeded(line), "none");
  assert.equal(overrideNeeded({ ...line, unitPrice: 650 }), "director");
  assert.equal(overrideNeeded({ ...line, unitPrice: 600 }), "both");
  assert.equal(overrideNeeded({ unitPrice: 10 }), "none"); // a typed line, not from the list
  assert.equal(strictest(["none", "both", "director"]), "both");

  const a = { uid: "a", director: true },
    b = { uid: "b", director: true },
    cfo = { uid: "c" };
  assert.equal(overrideStatus({ need: "director", actor: cfo, activeDirectors: 2 }).met, false);
  assert.equal(overrideStatus({ need: "director", actor: a, activeDirectors: 2 }).met, true);
  assert.equal(overrideStatus({ need: "both", actor: a, activeDirectors: 2 }).blocked, true);
  assert.equal(overrideStatus({ need: "both", actor: a, activeDirectors: 2, reason: "Bulk order" }).met, false);
  assert.equal(
    overrideStatus({ need: "both", actor: b, approvals: [a], activeDirectors: 2, reason: "Bulk order" }).met,
    true
  );
  // no directors marked yet: the rule waits and the normal approval applies
  assert.equal(overrideStatus({ need: "both", actor: cfo, activeDirectors: 0 }).met, true);
});

test("spending: either director to ₦50k, the CFO to ₦250k, both directors above or for equipment", () => {
  assert.equal(spendStep({ amount: 50000 }), "director");
  assert.equal(spendStep({ amount: 50001 }), "cfo");
  assert.equal(spendStep({ amount: 250001 }), "both");
  assert.equal(spendStep({ amount: 1000, category: "Equipment" }), "both");
  assert.equal(spendStep({ amount: 60000 }, { cfoUpTo: 50000, eitherDirectorUpTo: 70000 }), "director");

  const ceo = { uid: "ceo", director: true, assignments: [{ roleId: "ceo" }] },
    cfo = { uid: "cfo", director: true, assignments: [{ roleId: "cfo" }] },
    acct = { uid: "acc", assignments: [{ roleId: "accountant" }] };
  const e = (amount, extra = {}) => ({ amount, submittedBy: "x", category: "Rent", ...extra });
  assert.equal(evaluateSpend({ expense: e(40000), actor: ceo, activeDirectors: 2 }).completes, true);
  assert.equal(evaluateSpend({ expense: e(40000), actor: acct, activeDirectors: 2, canApprove: true }).ok, false);
  assert.equal(evaluateSpend({ expense: e(100000), actor: ceo, activeDirectors: 2 }).ok, false);
  assert.equal(evaluateSpend({ expense: e(100000), actor: cfo, activeDirectors: 2 }).completes, true);
  const big = evaluateSpend({ expense: e(400000), actor: ceo, activeDirectors: 2 });
  assert.equal(big.ok && big.completes, false);
  assert.equal(
    evaluateSpend({ expense: e(400000, { approvals: [{ uid: "ceo", director: true }] }), actor: cfo, activeDirectors: 2 })
      .completes,
    true
  );
  assert.equal(evaluateSpend({ expense: e(400000, { submittedBy: "cfo" }), actor: cfo, activeDirectors: 2 }).ok, false);
  // before directors are marked, the old rule stands
  assert.equal(evaluateSpend({ expense: e(400000), actor: acct, activeDirectors: 0, canApprove: true }).completes, true);
});

test("never rounds down and handles empty input", () => {
  assert.equal(roundUp(101, 50), 150);
  assert.equal(roundUp(100, 50), 100);
  const z = price({}, 0);
  assert.equal(z.total, 0);
  assert.equal(z.unitPrice, 0);
  assert.deepEqual(quoteLine(jotter, price(jotter, 100)), { description: "Branded jotter (A5)", qty: 100, unitPrice: 695 });
});
