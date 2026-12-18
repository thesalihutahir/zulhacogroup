import test from "node:test";
import assert from "node:assert/strict";
import { financeOverview, periodFor, monthRange, change, cashEffect } from "../lib/core/finance-overview.js";

const row = (account, division, month, debit, credit) => ({ account, division, month, debit, credit });
const rows = [
  row("1010", "prints", "2026-11", 500000, 0),
  row("4000", "prints", "2026-11", 0, 500000), // ₦5,000 sale paid
  row("5000", "prints", "2026-11", 120000, 0),
  row("1000", "prints", "2026-11", 0, 120000), // ₦1,200 materials
  row("1010", "prints", "2026-12", 1000000, 0),
  row("4000", "prints", "2026-12", 0, 1000000),
  row("5200", "group", "2026-12", 300000, 0),
  row("1010", "group", "2026-12", 0, 300000),
  row("1020", "aid", "2026-12", 50000, 0),
  row("4100", "aid", "2026-12", 0, 50000),
];

test("periods and month ranges", () => {
  assert.deepEqual(monthRange("2026-11", "2027-02"), ["2026-11", "2026-12", "2027-01", "2027-02"]);
  const p = periodFor("quarter", "2027-01");
  assert.deepEqual([p.from, p.to, p.prevFrom, p.prevTo], ["2026-11", "2027-01", "2026-08", "2026-10"]);
  assert.equal(change(150, 100), 50);
  assert.equal(change(5, 0), null);
  assert.equal(change(-50, -100), 50);
});
test("balance, income, expenses and profit for the group and one division", () => {
  const g = financeOverview(rows, { period: periodFor("month", "2026-12") });
  assert.equal(g.kpis.income.value, 1050000);
  assert.equal(g.kpis.expenses.value, 300000);
  assert.equal(g.kpis.profit.value, 750000);
  assert.equal(g.kpis.balance.value, 500000 - 120000 + 1000000 - 300000 + 50000);
  assert.equal(g.kpis.income.change, 110); // ₦10,500 vs ₦5,000
  const p = financeOverview(rows, { period: periodFor("month", "2026-12"), division: "prints" });
  assert.equal(p.kpis.income.value, 1000000);
  assert.equal(p.kpis.expenses.value, 0);
  assert.equal(p.kpis.balance.value, 1380000);
  assert.equal(g.trend.length, 12);
  assert.deepEqual(g.trend.at(-1), { month: "2026-12", income: 1050000, expenses: 300000, profit: 750000 });
  const y = financeOverview(rows, { period: periodFor("year", "2026-12") });
  assert.deepEqual(
    y.breakdown.map((b) => [b.code, b.slot]),
    [
      ["materials", 1],
      ["premises", 3],
    ]
  );
  assert.equal(y.totalSpend, 420000);
});
test("spending groups keep a fixed order and colour; unlisted accounts go to Everything else", () => {
  const many = ["5000", "5100", "5200", "5210", "5220", "5230", "5240", "5900"].map((a, i) =>
    row(a, "group", "2026-12", (i + 1) * 1000, 0)
  );
  const o = financeOverview(many, { period: periodFor("month", "2026-12") });
  assert.deepEqual(
    o.breakdown.map((b) => b.slot),
    [1, 2, 3, 4, 5, 6]
  );
  assert.equal(o.breakdown.at(-1).amount, 7000 + 8000);
  assert.equal(o.breakdown[2].amount, 3000 + 4000);
});
test("cash effect of a journal", () => {
  assert.equal(
    cashEffect({
      lines: [
        { account: "1010", debit: 900, credit: 0 },
        { account: "1100", debit: 0, credit: 900 },
      ],
    }),
    900
  );
  assert.equal(
    cashEffect({
      lines: [
        { account: "1100", debit: 900, credit: 0 },
        { account: "4000", debit: 0, credit: 900 },
      ],
    }),
    0
  );
  assert.equal(
    cashEffect(
      {
        lines: [
          { account: "5200", debit: 300, credit: 0 },
          { account: "1000", debit: 0, credit: 300, division: "aid" },
        ],
      },
      "prints"
    ),
    0
  );
});
