import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../lib/core/ledger.js";

const sum = (lines, k) => lines.reduce((s, l) => s + l[k], 0);
const balanced = (lines) => {
  assert.equal(L.validateLines(lines).ok, true, JSON.stringify(L.validateLines(lines)));
  assert.equal(sum(lines, "debit"), sum(lines, "credit"));
};

test("money is handled in whole kobo", () => {
  assert.equal(L.toMinor(1234.56), 123456);
  assert.equal(L.toMinor(0.1 + 0.2), 30);
  assert.equal(L.fromMinor(123456), 1234.56);
});
test("every posting balances", () => {
  balanced(L.invoiceIssue({ division: "prints", net: 100000, vat: 7500 }));
  balanced(L.invoiceIssue({ division: "prints", net: 100000 }));
  balanced(L.customerPayment({ division: "prints", amount: 50000, method: "transfer" }));
  balanced(L.customerPayment({ division: "prints", amount: 50000, method: "cash", toDeposits: true }));
  balanced(L.creditNote({ division: "prints", net: 20000, vat: 1500 }));
  balanced(L.expensePaid({ division: "apparel", category: "Materials and supplies", amount: 75000, method: "cash" }));
  balanced(L.donationReceived({ amount: 500000 }));
  balanced(L.payrollPaid({ division: "aid", net: 90000 }));
  balanced(
    L.payrollApproved([
      {
        division: "prints",
        gross: 200000,
        employerPension: 16000,
        employerOther: 4000,
        net: 150000,
        tax: 20000,
        pension: 16000,
        advance: 4000,
        other: 10000,
      },
    ])
  );
});
test("invalid journals are rejected", () => {
  assert.equal(
    L.validateLines([
      { account: "1010", debit: 100, credit: 0 },
      { account: "4000", debit: 0, credit: 90 },
    ]).ok,
    false
  );
  assert.equal(
    L.validateLines([
      { account: "9999", debit: 100, credit: 0 },
      { account: "4000", debit: 0, credit: 100 },
    ]).ok,
    false
  );
  assert.equal(
    L.validateLines([
      { account: "1010", debit: 100.5, credit: 0 },
      { account: "4000", debit: 0, credit: 100.5 },
    ]).ok,
    false
  );
  assert.equal(
    L.validateLines([
      { account: "1010", debit: 100, credit: 100 },
      { account: "4000", debit: 0, credit: 0 },
    ]).ok,
    false
  );
  assert.equal(L.validateLines([{ account: "1010", debit: 100, credit: 0 }]).ok, false);
});
test("reversing a journal cancels it out", () => {
  const j = L.invoiceIssue({ division: "aid", net: 5000, vat: 375 });
  const rows = [...j, ...L.reverseLines(j)].map((l) => ({ ...l, month: "2026-03" }));
  const tb = L.trialBalance(rows);
  assert.equal(tb.debit, 0);
  assert.equal(tb.credit, 0);
});
function post(rows, lines, month) {
  lines.forEach((l) => rows.push({ ...l, month }));
}
test("reports follow from postings: P&L, trial balance, balance sheet", () => {
  const rows = [];
  post(rows, L.invoiceIssue({ division: "prints", net: 100000, vat: 7500 }), "2026-03"); // Dr AR 107500, Cr Sales 100000, Cr VAT 7500
  post(rows, L.customerPayment({ division: "prints", amount: 60000, method: "transfer" }), "2026-03"); // Dr Bank 60000, Cr AR 60000
  post(
    rows,
    L.expensePaid({ division: "prints", category: "Materials and supplies", amount: 30000, method: "transfer" }),
    "2026-04"
  );
  post(rows, L.invoiceIssue({ division: "apparel", net: 40000 }), "2026-04");
  const tb = L.trialBalance(rows);
  assert.equal(tb.debit, tb.credit);
  const pl = L.profitAndLoss(rows, { from: "2026-03", to: "2026-04" });
  assert.equal(pl.totalIncome, 140000);
  assert.equal(pl.totalExpenses, 30000);
  assert.equal(pl.profit, 110000);
  const plPrints = L.profitAndLoss(rows, { from: "2026-03", to: "2026-04", division: "prints" });
  assert.equal(plPrints.totalIncome, 100000);
  assert.equal(plPrints.profit, 70000);
  const march = L.profitAndLoss(rows, { from: "2026-03", to: "2026-03" });
  assert.equal(march.profit, 100000);
  const bs = L.balanceSheet(rows);
  assert.equal(bs.balanced, true);
  assert.equal(bs.assets.find((a) => a.code === "1100").amount, 107500 - 60000 + 40000);
});

import {
  computeInvoice,
  outstandingMinor,
  invoiceStatus,
  addMoney,
  depositNet,
  balanceNet,
} from "../lib/core/invoice.js";
test("invoice totals add up in kobo, with and without VAT", () => {
  const a = computeInvoice(
    [
      { description: "Cards", qty: 3, unitPrice: 1000.1 },
      { description: "Flyers", qty: 1, unitPrice: 99.9 },
    ],
    0
  );
  assert.equal(a.total, 3100.2);
  assert.equal(a.vat, 0);
  const b = computeInvoice([{ description: "Banner", qty: 2, unitPrice: 5000 }], 7.5);
  assert.equal(b.net, 10000);
  assert.equal(b.vat, 750);
  assert.equal(b.total, 10750);
});
test("status follows payments and credit notes", () => {
  const inv = { total: 10000, paid: 0, credited: 0, status: "issued" };
  assert.equal(invoiceStatus(inv), "issued");
  assert.equal(invoiceStatus({ ...inv, paid: 4000 }), "part_paid");
  assert.equal(invoiceStatus({ ...inv, paid: 10000 }), "paid");
  assert.equal(invoiceStatus({ ...inv, paid: 6000, credited: 4000 }), "paid");
  assert.equal(invoiceStatus({ ...inv, status: "void" }), "void");
  assert.equal(outstandingMinor({ total: 10000, paid: 12000 }), 0);
  assert.equal(addMoney(0.1, 0.2), 0.3);
});
test("deposit and balance invoices never over-bill an order", () => {
  assert.equal(depositNet(250000, 30), 75000);
  const inv = [
    { status: "paid", net: 75000 },
    { status: "void", net: 999 },
  ];
  assert.equal(balanceNet(250000, inv), 175000);
  assert.equal(balanceNet(100, [{ status: "issued", net: 500 }]), 0);
});

test("bankPostAccounts: income, owners, bank and expense accounts for unmatched bank lines, never retired ones", async () => {
  const { bankPostAccounts, ACCOUNTS } = await import("../lib/core/ledger.js");
  const opts = bankPostAccounts();
  const codes = opts.map((o) => o.value);
  assert.ok(codes.includes("4000"));
  assert.ok(codes.includes("6160") || ACCOUNTS.some((a) => a.code === "6160" && a.retired));
  for (const o of opts) {
    const a = ACCOUNTS.find((x) => x.code === o.value);
    assert.ok(a && !a.retired, `${o.value} should not be retired`);
    assert.equal(o.label, `${a.code} ${a.name}`);
  }
  assert.ok(codes.includes("1010"), "money moved between the two banks");
});
