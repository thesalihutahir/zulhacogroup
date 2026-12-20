import { test } from "node:test";
import assert from "node:assert/strict";
import { booksBlocks, cashDetails, kobo, signedKobo, bookDay } from "../lib/core/books-view.js";

const pack = (over = {}) => ({
  profitMonth: {
    income: [{ code: "4000", name: "Sales", amount: 500000 }],
    expenses: [],
    totalIncome: 500000,
    totalExpenses: 0,
    profit: 500000,
  },
  profitYear: { income: [], expenses: [], totalIncome: 0, totalExpenses: 0, profit: -2000 },
  cash: [],
  sales: [],
  expenses: [],
  debtors: { opening: 0, invoiced: 500000, received: 0, closing: 500000 },
  creditors: { opening: 0, billed: 0, paid: 0, closing: 0 },
  payroll: [],
  trialBalance: { rows: [], debit: 0, credit: 0 },
  balanceSheet: null,
  general: [],
  ...over,
});

test("money and dates", () => {
  assert.equal(kobo(123450), "₦1,234.50");
  assert.equal(signedKobo(-5000), "(₦50.00)");
  assert.equal(bookDay(Date.UTC(2026, 11, 4, 23, 30)), "05 Dec 2026"); // Lagos is an hour ahead
  assert.equal(cashDetails({ date: 0, kind: "Payment", ref: "ZG-1", memo: "Payment ZG-1" }), "Payment ZG-1");
  assert.equal(cashDetails({ date: 0, kind: "Payment", ref: "ZG-1", memo: "cash" }), "Payment ZG-1 · cash");
});

test("books blocks: cards, sections in order, optional ones left out", () => {
  const b = booksBlocks(pack(), "2026-12");
  assert.equal(b[0].kind, "cards");
  assert.deepEqual(b[0].items[2], { label: "Profit this month", value: "₦5,000.00" });
  const heads = b.filter((x) => x.kind === "section").map((x) => x.heading);
  assert.deepEqual(heads, [
    "Cash book",
    "Sales day book",
    "Expenses book",
    "Debtors (what customers owe)",
    "Profit and loss, this month",
    "Profit and loss, 2026 to date",
    "Trial balance at December 2026",
  ]);
  assert.deepEqual(b[1].parts, [{ kind: "soft", text: "No money moved this month." }]);
  assert.equal(b[2].parts[0].empty, "No sales this month");
  const ytd = b.find((x) => x.heading === "Profit and loss, 2026 to date").parts[0];
  assert.deepEqual(ytd.rows.at(-1), ["Loss", "(₦20.00)"]);
  assert.equal(b.at(-1).kind, "label");
});

test("books blocks: cash accounts carry their opening and closing line", () => {
  const b = booksBlocks(
    pack({
      cash: [
        {
          name: "Moniepoint",
          opening: 0,
          closing: 1000,
          entries: [{ date: 0, kind: "Receipt", in: 1000, balance: 1000 }],
        },
      ],
      creditors: { opening: 100, billed: 0, paid: 0, closing: 100 },
    }),
    "2026-12"
  );
  assert.equal(b[1].parts[0].label, "Moniepoint: opening ₦0.00, closing ₦10.00");
  assert.deepEqual(b[1].parts[0].rows[0], ["Receipt", "₦10.00", "", "₦10.00"]);
  assert.ok(b.some((x) => x.heading === "Creditors (what we owe suppliers)"));
});
