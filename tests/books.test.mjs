import test from "node:test";
import assert from "node:assert/strict";
import { invoiceIssue, customerPayment, expensePaid } from "../lib/core/ledger.js";
import { buildBooks, bookCsv, monthEnd, BOOKS } from "../lib/core/books.js";

// Build journals and the running balance rows the way lib/ledger.js stores them.
function ledger(entries) {
  const journals = [],
    agg = {};
  entries.forEach(([month, day, source, memo, lines], i) => {
    journals.push({ id: `j${i}`, month, date: Date.parse(`${month}-${day}T10:00:00Z`), source, memo, lines });
    for (const l of lines) {
      const k = `${l.account}_${l.division || "group"}_${month}`;
      const e =
        agg[k] || (agg[k] = { account: l.account, division: l.division || "group", month, debit: 0, credit: 0 });
      e.debit += l.debit;
      e.credit += l.credit;
    }
  });
  return { journals, balances: Object.values(agg) };
}

const { journals, balances } = ledger([
  ["2026-12", "20", { type: "invoice", ref: "INV-1" }, "Old sale", invoiceIssue({ division: "prints", net: 50000_00 })],
  ["2027-01", "05", { type: "invoice", ref: "INV-2" }, "Jotters", invoiceIssue({ division: "prints", net: 70000_00 })],
  [
    "2027-01",
    "06",
    { type: "payment", ref: "ZG-PR-1" },
    "Paid",
    customerPayment({ division: "prints", amount: 70000_00, method: "transfer" }),
  ],
  ["2027-01", "09", { type: "invoice", ref: "INV-3" }, "Shirts", invoiceIssue({ division: "apparel", net: 30000_00 })],
  [
    "2027-01",
    "10",
    { type: "expense", ref: "Materials and supplies" },
    "Paper",
    expensePaid({ division: "prints", category: "Materials and supplies", amount: 47000_00, method: "transfer" }),
  ],
]);

test("group books for a month: cash, sales, expenses, debtors and balanced trial balance", () => {
  const b = buildBooks({ month: "2027-01", journals: journals.filter((j) => j.month === "2027-01"), balances });
  assert.equal(b.sales.length, 2);
  assert.equal(
    b.sales.reduce((t, s) => t + s.net, 0),
    100000_00
  );
  assert.equal(b.expenses[0].amount, 47000_00);
  const bank = b.cash.find((c) => c.account === "1000");
  assert.equal(bank.opening, 0);
  assert.equal(bank.totalIn, 70000_00);
  assert.equal(bank.closing, 23000_00);
  assert.equal(b.debtors.opening, 50000_00); // December's unpaid invoice
  assert.equal(b.debtors.closing, 80000_00);
  assert.ok(b.balanced);
  assert.equal(b.profitMonth.profit, 53000_00);
  assert.equal(b.profitYear.profit, 53000_00);
  assert.ok(b.balanceSheet.balanced);
});

test("a division's books leave the others out", () => {
  const b = buildBooks({
    month: "2027-01",
    division: "apparel",
    journals: journals.filter((j) => j.month === "2027-01"),
    balances,
  });
  assert.equal(b.sales.length, 1);
  assert.equal(b.expenses.length, 0);
  assert.equal(b.cash.length, 0);
  assert.equal(b.balanceSheet, null);
  assert.equal(b.profitMonth.profit, 30000_00);
});

test("every book downloads as CSV", () => {
  const b = buildBooks({ month: "2027-01", journals: journals.filter((j) => j.month === "2027-01"), balances });
  for (const { id } of BOOKS) assert.ok(bookCsv(b, id).length > 10, id);
  assert.match(bookCsv(b, "cash"), /Closing balance,700\.00,470\.00|Closing balance,70000\.00,47000\.00,23000\.00/);
  assert.equal(monthEnd("2027-02"), "2027-02-28");
  assert.equal(monthEnd("2028-02"), "2028-02-29");
});
