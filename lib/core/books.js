// The monthly books, built from the ledger alone: every sale, payment, expense and pay run is already a journal.
// Pure functions (amounts in kobo), so the same pack is shown on screen, frozen at month end and downloaded.
import { ACCOUNT, ACCOUNTS, trialBalance, profitAndLoss, balanceSheet } from "./ledger.js";

export const CASH_ACCOUNTS = ["1000", "1010", "1050", "1020"];
const KIND = {
  invoice: "Sale",
  credit: "Credit note",
  payment: "Customer payment",
  donation: "Donation",
  paystack_fee: "Paystack fee",
  settlement: "Paystack payout",
  refund: "Refund",
  expense: "Expense",
  payroll: "Pay run",
  "payroll-paid": "Salaries paid",
  reversal: "Reversal",
  manual: "Manual journal",
  asset: "Asset bought",
  "asset-out": "Asset sold or written off",
  depreciation: "Depreciation",
  loan: "Financing",
  "loan-pay": "Instalment",
  "murabaha-profit": "Murabaha profit",
  bill: "Supplier bill",
  "bill-pay": "Bill paid",
  owner: "Owners' money",
  move: "Money moved",
  petty: "Petty cash",
  bank: "From bank statement",
};
export const kindOf = (j) => KIND[j.source?.type] || "Journal";
const inScope = (division) => (l) => !division || (l.division || "group") === division;
const prevMonth = (m) => {
  const [y, mo] = m.split("-").map(Number);
  return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, "0")}`;
};
/** Last calendar day of a month, as YYYY-MM-DD. */
export const monthEnd = (m) => {
  const [y, mo] = m.split("-").map(Number);
  return `${m}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, "0")}`;
};
const balanceOf = (rows, account, division, upTo) =>
  rows
    .filter((r) => r.account === account && r.month <= upTo && (!division || r.division === division))
    .reduce((t, r) => t + (r.debit || 0) - (r.credit || 0), 0);

/**
 * buildBooks({ month: "2027-01", division: null|"prints", journals, balances })
 * `from`: the first month, for a longer period than one month.
 * journals: that period's journals ({ id, date, memo, source, lines, reversed }); balances: all ledgerBalances rows.
 * Returns every book a small company keeps for the month, for one division or the whole Group.
 */
export function buildBooks({ month, from = month, division = null, journals = [], balances = [] }) {
  const keep = inScope(division);
  const js = journals
    .filter((j) => !j.month || (j.month >= from && j.month <= month))
    .map((j) => ({ ...j, lines: (j.lines || []).filter(keep) }))
    .filter((j) => j.lines.length)
    .sort((a, b) => (a.date || 0) - (b.date || 0));
  const row = (j, extra) => ({
    date: j.date || null,
    ref: j.source?.ref || "",
    kind: kindOf(j),
    memo: j.memo || "",
    ...extra,
  });

  // Cash book: every movement on cash, bank and Paystack, with opening and closing balances.
  const cash = CASH_ACCOUNTS.map((code) => {
    const opening = balanceOf(balances, code, division, prevMonth(from));
    let run = opening;
    const entries = [];
    for (const j of js)
      for (const l of j.lines.filter((x) => x.account === code)) {
        run += l.debit - l.credit;
        entries.push(row(j, { in: l.debit, out: l.credit, balance: run }));
      }
    return {
      account: code,
      name: ACCOUNT[code].name,
      opening,
      entries,
      totalIn: entries.reduce((t, e) => t + e.in, 0),
      totalOut: entries.reduce((t, e) => t + e.out, 0),
      closing: run,
    };
  }).filter((c) => c.opening || c.entries.length);

  // Sales day book: income credited (sales and donations), and credit notes that reduce it.
  const sales = [];
  for (const j of js) {
    const inc = j.lines.filter((l) => ACCOUNT[l.account]?.type === "income");
    const vat = j.lines.filter((l) => l.account === "2300");
    if (!inc.length) continue;
    const amt = inc.reduce((t, l) => t + l.credit - l.debit, 0),
      v = vat.reduce((t, l) => t + l.credit - l.debit, 0);
    sales.push(row(j, { net: amt, vat: v, gross: amt + v, division: inc[0].division || "group" }));
  }

  // Expenses and purchases book: everything charged to an expense account.
  const expenses = [];
  for (const j of js)
    for (const l of j.lines.filter((x) => ACCOUNT[x.account]?.type === "expense"))
      expenses.push(row(j, { account: l.account, accountName: ACCOUNT[l.account].name, amount: l.debit - l.credit }));

  // Debtors: what customers owe (accounts receivable) at the start and end of the month.
  const debtors = {
    opening: balanceOf(balances, "1100", division, prevMonth(from)),
    invoiced: js.flatMap((j) => j.lines.filter((l) => l.account === "1100")).reduce((t, l) => t + l.debit, 0),
    received: js.flatMap((j) => j.lines.filter((l) => l.account === "1100")).reduce((t, l) => t + l.credit, 0),
    closing: balanceOf(balances, "1100", division, month),
  };

  // Creditors: what we owe suppliers (accounts payable).
  const creditors = {
    opening: -balanceOf(balances, "2000", division, prevMonth(from)),
    billed: js.flatMap((j) => j.lines.filter((l) => l.account === "2000")).reduce((t, l) => t + l.credit, 0),
    paid: js.flatMap((j) => j.lines.filter((l) => l.account === "2000")).reduce((t, l) => t + l.debit, 0),
    closing: -balanceOf(balances, "2000", division, month),
  };

  // Payroll: the month's pay runs and salary payments.
  const payroll = js
    .filter((j) => ["payroll", "payroll-paid"].includes(j.source?.type))
    .map((j) =>
      row(j, {
        gross: j.lines
          .filter((l) => ["5100", "5110", "6010", "6020", "6030"].includes(l.account))
          .reduce((t, l) => t + l.debit, 0),
        paid: j.lines.filter((l) => l.account === "2200").reduce((t, l) => t + l.debit, 0),
      })
    );

  const year = month.slice(0, 4);
  const general = js.map((j) =>
    row(j, {
      id: j.id,
      reversed: !!j.reversed,
      lines: j.lines.map((l) => ({
        account: l.account,
        name: ACCOUNT[l.account]?.name || l.account,
        division: l.division || "group",
        debit: l.debit,
        credit: l.credit,
      })),
    })
  );
  const tb = trialBalance(balances, { upToMonth: month, division });
  return {
    month,
    from,
    division: division || "group",
    cash,
    sales,
    expenses,
    debtors,
    creditors,
    payroll,
    general,
    trialBalance: tb,
    profitMonth: profitAndLoss(balances, { from, to: month, division }),
    profitYear: profitAndLoss(balances, { from: `${year}-01`, to: month, division }),
    balanceSheet: division ? null : balanceSheet(balances, { upToMonth: month }),
    counts: { journals: js.length },
    balanced: tb.debit === tb.credit,
  };
}

/** The books that can be downloaded one by one, with their spreadsheet columns. */
export const BOOKS = [
  { id: "cash", label: "Cash book" },
  { id: "sales", label: "Sales day book" },
  { id: "expenses", label: "Expenses book" },
  { id: "payroll", label: "Payroll summary" },
  { id: "general", label: "General journal" },
  { id: "trial", label: "Trial balance" },
  { id: "profit", label: "Profit and loss" },
  { id: "balance", label: "Balance sheet" },
];

const naira = (k) => (k / 100).toFixed(2);
const day = (ms) => (ms ? new Date(ms + 3600000).toISOString().slice(0, 10) : "");
const q = (v) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (rows) => rows.map((r) => r.map(q).join(",")).join("\n") + "\n";

/** One book as CSV text (opens in Excel or Google Sheets). Amounts in naira. */
export function bookCsv(pack, id) {
  switch (id) {
    case "cash":
      return csv([
        ["Account", "Date", "Reference", "Type", "Details", "Money in", "Money out", "Balance"],
        ...pack.cash.flatMap((c) => [
          [c.name, "", "", "", "Opening balance", "", "", naira(c.opening)],
          ...c.entries.map((e) => [
            c.name,
            day(e.date),
            e.ref,
            e.kind,
            e.memo,
            naira(e.in),
            naira(e.out),
            naira(e.balance),
          ]),
          [c.name, "", "", "", "Closing balance", naira(c.totalIn), naira(c.totalOut), naira(c.closing)],
        ]),
      ]);
    case "sales":
      return csv([
        ["Date", "Reference", "Type", "Details", "Division", "Net", "VAT", "Gross"],
        ...pack.sales.map((s) => [
          day(s.date),
          s.ref,
          s.kind,
          s.memo,
          s.division,
          naira(s.net),
          naira(s.vat),
          naira(s.gross),
        ]),
      ]);
    case "expenses":
      return csv([
        ["Date", "Reference", "Type", "Details", "Account", "Amount"],
        ...pack.expenses.map((e) => [
          day(e.date),
          e.ref,
          e.kind,
          e.memo,
          `${e.account} ${e.accountName}`,
          naira(e.amount),
        ]),
      ]);
    case "payroll":
      return csv([
        ["Date", "Pay run", "Type", "Details", "Cost to company", "Salaries paid"],
        ...pack.payroll.map((p) => [day(p.date), p.ref, p.kind, p.memo, naira(p.gross), naira(p.paid)]),
      ]);
    case "general":
      return csv([
        ["Date", "Journal", "Reference", "Type", "Details", "Account", "Division", "Debit", "Credit"],
        ...pack.general.flatMap((j) =>
          j.lines.map((l) => [
            day(j.date),
            j.id,
            j.ref,
            j.kind + (j.reversed ? " (reversed)" : ""),
            j.memo,
            `${l.account} ${l.name}`,
            l.division,
            naira(l.debit),
            naira(l.credit),
          ])
        ),
      ]);
    case "trial":
      return csv([
        ["Account", "Name", "Debit", "Credit"],
        ...pack.trialBalance.rows.map((r) => [r.code, r.name, naira(r.debit), naira(r.credit)]),
        ["", "Total", naira(pack.trialBalance.debit), naira(pack.trialBalance.credit)],
      ]);
    case "profit": {
      const p = (x, label) => [
        [label, "", ""],
        ["Income", "", ""],
        ...x.income.map((r) => ["", `${r.code} ${r.name}`, naira(r.amount)]),
        ["", "Total income", naira(x.totalIncome)],
        ["Expenses", "", ""],
        ...x.expenses.map((r) => ["", `${r.code} ${r.name}`, naira(r.amount)]),
        ["", "Total expenses", naira(x.totalExpenses)],
        ["", x.profit >= 0 ? "Profit" : "Loss", naira(x.profit)],
      ];
      if (pack.from && pack.from !== pack.month) return csv(p(pack.profitMonth, `${pack.from} to ${pack.month}`));
      return csv([...p(pack.profitMonth, "This month"), ["", "", ""], ...p(pack.profitYear, "Year to date")]);
    }
    case "balance": {
      const b = pack.balanceSheet;
      if (!b) return csv([["The balance sheet is for the whole Group only."]]);
      const sec = (label, rows, total) => [
        [label, "", ""],
        ...rows.map((r) => ["", `${r.code} ${r.name}`, naira(r.amount)]),
        ["", `Total ${label.toLowerCase()}`, naira(total)],
      ];
      return csv([
        ...sec("Assets", b.assets, b.totalAssets),
        ...sec("Liabilities", b.liabilities, b.totalLiabilities),
        ...sec("Equity", [...b.equity, { code: "", name: "Profit to date", amount: b.earnings }], b.totalEquity),
      ]);
    }
    default:
      return null;
  }
}
export const accountName = (code) => ACCOUNT[code]?.name || code;
export const ACCOUNT_CODES = ACCOUNTS.map((a) => a.code);
