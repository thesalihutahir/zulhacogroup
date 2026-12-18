import test from "node:test";
import assert from "node:assert/strict";
import { calcPay, incomeTax, runTotals, canApproveRun } from "../lib/core/payroll.js";
import * as L from "../lib/core/ledger.js";

const cfg = {
  deductions: [
    {
      label: "Pension (employee)",
      kind: "percent",
      base: "basic",
      value: 8,
      side: "employee",
      category: "pension",
      reducesTax: true,
    },
    { label: "Pension (employer)", kind: "percent", base: "basic", value: 10, side: "employer", category: "pension" },
    { label: "Union dues", kind: "fixed", value: 500, side: "employee", category: "other" },
  ],
  taxBands: [
    { upTo: 1000000, rate: 10 },
    { upTo: null, rate: 20 },
  ],
}; // test numbers only, not real rates

test("no rules means no deductions: net equals gross", () => {
  const r = calcPay({ basic: 100000, allowances: [{ label: "Transport", amount: 20000 }] }, {});
  assert.equal(r.gross, 12000000);
  assert.equal(r.net, 12000000);
  assert.equal(r.tax, 0);
});
test("percent and fixed rules, adjustments and employer cost", () => {
  const r = calcPay(
    {
      basic: 100000,
      allowances: [{ label: "Housing", amount: 50000 }],
      adjustments: [
        { label: "Bonus", amount: 30000, kind: "earning" },
        { label: "Loan", amount: 5000, kind: "deduction", type: "advance" },
      ],
    },
    { deductions: cfg.deductions }
  );
  assert.equal(r.gross, 18000000); // 100k + 50k + 30k
  assert.equal(r.pension, 800000);
  assert.equal(r.other, 50000);
  assert.equal(r.advance, 500000);
  assert.equal(r.employerPension, 1000000);
  assert.equal(r.net, 18000000 - 800000 - 50000 - 500000);
});
test("progressive tax uses annual bands and is spread monthly", () => {
  // taxable 100,000 a month = 1,200,000 a year: 1,000,000 at 10% + 200,000 at 20% = 140,000 a year
  assert.equal(incomeTax(10000000, cfg.taxBands), Math.round(14000000 / 12));
  assert.equal(incomeTax(0, cfg.taxBands), 0);
  assert.equal(incomeTax(5000000, []), 0);
});
test("tax relief rules reduce taxable pay", () => {
  const withRelief = calcPay({ basic: 100000 }, cfg),
    without = calcPay(
      { basic: 100000 },
      { ...cfg, deductions: cfg.deductions.map((d) => ({ ...d, reducesTax: false })) }
    );
  assert.ok(withRelief.tax < without.tax);
});
test("a pay line always posts a balanced journal", () => {
  const calc = calcPay(
    {
      basic: 150000,
      allowances: [{ label: "Transport", amount: 25000 }],
      adjustments: [{ label: "Advance", amount: 10000, kind: "deduction", type: "advance" }],
    },
    cfg
  );
  const lines = L.payrollApproved([
    {
      division: "prints",
      gross: calc.gross,
      employerPension: calc.employerPension,
      employerOther: calc.employerOther,
      net: calc.net,
      tax: calc.tax,
      pension: calc.pension,
      advance: calc.advance,
      other: calc.other,
    },
  ]);
  assert.equal(L.validateLines(lines).ok, true);
  assert.equal(calc.net + calc.totalDeductions, calc.gross);
});
test("run totals add the lines", () => {
  const a = { calc: calcPay({ basic: 100 }, {}) },
    b = { calc: calcPay({ basic: 200 }, {}) };
  assert.equal(runTotals([a, b]).net, 30000);
});
test("the preparer cannot approve; approvals count towards the requirement", () => {
  const run = { status: "pending_approval", createdByUid: "p", approvals: [] };
  assert.equal(canApproveRun(run, "p").ok, false);
  const first = canApproveRun(run, "a", 2);
  assert.ok(first.ok && !first.completes);
  const second = canApproveRun({ ...run, approvals: [{ uid: "a" }] }, "b", 2);
  assert.ok(second.ok && second.completes);
  assert.equal(canApproveRun({ ...run, approvals: [{ uid: "a" }] }, "a", 2).ok, false);
  assert.equal(canApproveRun({ ...run, status: "draft" }, "a").ok, false);
});
