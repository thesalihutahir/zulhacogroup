import test from "node:test";
import assert from "node:assert/strict";
import { payTotals, payslipStatus } from "../lib/core/my-pay.js";

test("My pay totals count only paid slips; this year by month prefix", () => {
  const slips = [
    { month: "2026-11", status: "paid", net: 100 },
    { month: "2026-12", status: "approved", net: 50 },
    { month: "2025-12", status: "paid", net: 70 },
  ];
  assert.deepEqual(payTotals(slips, 2026), { ytd: 100, total: 170, count: 3 });
  assert.deepEqual(payslipStatus({ status: "paid", paidOn: "30 Nov 2026" }), {
    tone: "success",
    text: "Paid 30 Nov 2026",
  });
  assert.deepEqual(payslipStatus({ status: "approved" }), { tone: "info", text: "Approved, awaiting payment" });
});
