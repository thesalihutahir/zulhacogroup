import { test } from "node:test";
import assert from "node:assert/strict";
import { moneyText, statementBlocks, budgetLine } from "../lib/core/finance-view.js";

test("money in brackets when negative", () => {
  assert.equal(moneyText(250000), "₦2,500");
  assert.equal(moneyText(-150), "(₦1.5)");
});

test("profit and loss blocks: two tables, totals, by division", () => {
  const b = statementBlocks({
    pl: {
      income: [{ code: "4000", name: "Sales", amount: 1000000 }],
      expenses: [{ code: "5000", name: "Materials", amount: 400000 }],
      totalIncome: 1000000,
      totalExpenses: 400000,
      profit: 600000,
    },
    byDivision: [{ name: "Zulhaco Prints", income: 1000000, expenses: 400000, profit: 600000 }],
  });
  assert.deepEqual(
    b.map((x) => x.kind),
    ["table", "table", "totals", "table"]
  );
  assert.deepEqual(b[0].rows, [
    ["4000 Sales", "₦10,000"],
    ["Total income", "₦10,000"],
  ]);
  assert.deepEqual(b[0].totalRows, [1]);
  assert.deepEqual(b[2].totals, [["Profit", "₦6,000", true]]);
  assert.equal(b[3].heading, "By division");
});

test("trial balance flags when out of balance", () => {
  const b = statementBlocks({
    tb: { rows: [{ code: "1000", name: "Bank", debit: 5, credit: 0 }], debit: 5, credit: 4 },
  });
  assert.equal(b[1].tone, "danger");
  assert.deepEqual(b[0].rows[0], ["1000 Bank", "₦0.05", ""]);
});

test("budget lines warn near and over", () => {
  assert.equal(budgetLine({ category: "A", budget: 100, spent: 90 }).note, "90% used");
  const over = budgetLine({ category: "A", budget: 100, spent: 150 });
  assert.equal(over.tone, "danger");
  assert.equal(over.pct, 100);
  assert.equal(over.note, "Over budget by ₦50");
  assert.equal(budgetLine({ category: "A", budget: 100, spent: 10 }).note, null);
});
