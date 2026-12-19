// Double-entry accounting core. All amounts are whole kobo (integers) so nothing is lost to floating point.
export const toMinor = (n) => Math.round(Number(n) * 100);
export const fromMinor = (m) => m / 100;

// Default chart of accounts. Your accountant should review it before real use.
export const ACCOUNTS = [
  { code: "1000", name: "Cash on hand", type: "asset" },
  { code: "1010", name: "Bank", type: "asset" },
  { code: "1020", name: "Paystack clearing", type: "asset" },
  { code: "1050", name: "Petty cash", type: "asset" },
  { code: "1100", name: "Accounts receivable", type: "asset" },
  { code: "1200", name: "Inventory", type: "asset" },
  { code: "1300", name: "Staff advances", type: "asset" },
  { code: "1500", name: "Equipment and fixed assets (cost)", type: "asset" },
  { code: "1510", name: "Accumulated depreciation", type: "asset" },
  { code: "2000", name: "Accounts payable", type: "liability" },
  { code: "2100", name: "Customer deposits", type: "liability" },
  { code: "2200", name: "Payroll payable", type: "liability" },
  { code: "2210", name: "PAYE payable", type: "liability" },
  { code: "2220", name: "Pension payable", type: "liability" },
  { code: "2230", name: "Other statutory payable", type: "liability" },
  { code: "2300", name: "VAT payable", type: "liability" },
  { code: "2400", name: "Murabaha and loans payable", type: "liability" },
  { code: "2410", name: "Deferred Murabaha profit (less)", type: "liability" },
  { code: "2500", name: "Directors' current accounts", type: "liability" },
  { code: "3000", name: "Share capital", type: "equity" },
  { code: "3100", name: "Retained earnings", type: "equity" },
  { code: "3200", name: "Dividends paid", type: "equity" },
  { code: "4000", name: "Sales revenue", type: "income" },
  { code: "4100", name: "Donations income", type: "income" },
  { code: "4900", name: "Other income", type: "income" },
  { code: "5000", name: "Cost of materials", type: "expense" },
  { code: "5100", name: "Salaries and wages", type: "expense" },
  { code: "5110", name: "Employer contributions", type: "expense" },
  { code: "5200", name: "Rent", type: "expense" },
  { code: "5210", name: "Utilities", type: "expense" },
  { code: "5220", name: "Transport and delivery", type: "expense" },
  { code: "5230", name: "Marketing", type: "expense" },
  { code: "5240", name: "Professional fees", type: "expense" },
  { code: "5250", name: "Software and subscriptions", type: "expense" },
  { code: "5260", name: "Repairs and maintenance", type: "expense" },
  { code: "5270", name: "Equipment", type: "expense" },
  { code: "5280", name: "Training", type: "expense" },
  { code: "5290", name: "Bank and payment charges", type: "expense" },
  { code: "5300", name: "Depreciation", type: "expense" },
  { code: "5310", name: "Murabaha profit (finance cost)", type: "expense" },
  { code: "5900", name: "Other expenses", type: "expense" },
];
export const ACCOUNT = Object.fromEntries(ACCOUNTS.map((a) => [a.code, a]));
export const EXPENSE_ACCOUNT = {
  "Materials and supplies": "5000",
  Equipment: "5270",
  "Transport and delivery": "5220",
  Utilities: "5210",
  Rent: "5200",
  "Repairs and maintenance": "5260",
  Marketing: "5230",
  "Professional fees": "5240",
  "Software and subscriptions": "5250",
  Training: "5280",
  Other: "5900",
};
const CASH = { cash: "1000", transfer: "1010", paystack: "1020", petty: "1050", other: "1010" };
/** Where money can sit, for transfers and payments. */
export const MONEY_PLACES = [
  { value: "transfer", label: "Bank", account: "1010" },
  { value: "cash", label: "Cash on hand", account: "1000" },
  { value: "petty", label: "Petty cash", account: "1050" },
  { value: "paystack", label: "Paystack balance", account: "1020" },
];
export const cashAccount = (method) => CASH[method] || "1010";

const dr = (account, amount, division) => ({ account, debit: amount, credit: 0, division: division || null });
const cr = (account, amount, division) => ({ account, debit: 0, credit: amount, division: division || null });
const nz = (l) => l.filter((x) => x.debit > 0 || x.credit > 0);

/** A journal is valid when every line is one-sided, accounts exist, and total debits equal total credits. */
export function validateLines(lines) {
  if (!Array.isArray(lines) || lines.length < 2) return { ok: false, reason: "A journal needs at least two lines." };
  let d = 0,
    c = 0;
  for (const l of lines) {
    if (!ACCOUNT[l.account]) return { ok: false, reason: `Unknown account ${l.account}.` };
    if (!Number.isInteger(l.debit) || !Number.isInteger(l.credit) || l.debit < 0 || l.credit < 0)
      return { ok: false, reason: "Amounts must be whole kobo and not negative." };
    if (l.debit > 0 === l.credit > 0) return { ok: false, reason: "Each line must be either a debit or a credit." };
    d += l.debit;
    c += l.credit;
  }
  if (d !== c) return { ok: false, reason: `Debits (${d}) and credits (${c}) must be equal.` };
  return { ok: true, total: d };
}
export const reverseLines = (lines) => lines.map((l) => ({ ...l, debit: l.credit, credit: l.debit }));

// ---- Postings (one function per business event) ----
export const invoiceIssue = ({ division, net, vat = 0 }) =>
  nz([dr("1100", net + vat, division), cr("4000", net, division), cr("2300", vat, division)]);
export const customerPayment = ({ division, amount, method, toDeposits = false }) => [
  dr(cashAccount(method), amount, division),
  cr(toDeposits ? "2100" : "1100", amount, division),
];
export const creditNote = ({ division, net, vat = 0 }) =>
  nz([dr("4000", net, division), dr("2300", vat, division), cr("1100", net + vat, division)]);
export const expensePaid = ({ division, category, amount, method }) => [
  dr(EXPENSE_ACCOUNT[category] || "5900", amount, division),
  cr(cashAccount(method), amount, division),
];
export const donationReceived = ({ amount }) => [dr("1020", amount, "aid"), cr("4100", amount, "aid")];
/** Payroll approval: expense and liabilities. lines: [{division, gross, employerPension, employerOther, net, tax, pension, advance, other}] (kobo) */
export function payrollApproved(lines) {
  const out = [];
  for (const l of lines) {
    const ep = l.employerPension || 0,
      eo = l.employerOther || 0;
    out.push(
      dr("5100", l.gross, l.division),
      dr("5110", ep + eo, l.division),
      cr("2200", l.net, l.division),
      cr("2210", l.tax || 0, l.division),
      cr("2220", (l.pension || 0) + ep, l.division),
      cr("1300", l.advance || 0, l.division),
      cr("2230", (l.other || 0) + eo, l.division)
    );
  }
  return nz(out);
}
/** Paystack keeps its fee from each payment: an expense, taken out of the Paystack clearing balance. */
export const paymentFee = ({ division, amount }) => nz([dr("5290", amount, division), cr("1020", amount, division)]);
/** Paystack paid its balance into the bank (net of fees already recorded). */
export const settlementReceived = ({ amount }) => [dr("1010", amount, "group"), cr("1020", amount, "group")];
/** Money returned to a customer for a paid invoice: revenue and VAT reversed, cash out of Paystack. */
export const refundPaid = ({ division, net, vat = 0 }) =>
  nz([dr("4000", net, division), dr("2300", vat, division), cr("1020", net + vat, division)]);
// ---- Company records: assets, Murabaha, supplier bills, owners' money, transfers ----
/** How a new asset was paid for: from the bank or cash, on credit from the supplier, by an owner personally,
 *  or owned before the books began (opening balance). */
const FUNDING = { credit: "2000", owner: "2500", opening: "3100" };
export const assetBought = ({ division, cost, funding }) => [
  dr("1500", cost, division),
  cr(FUNDING[funding] || cashAccount(funding), cost, division),
];
/** Murabaha: the bank buys the goods and sells them to us at cost plus an agreed profit, paid in instalments.
 *  We owe the full price at once; the profit part is held back and becomes a cost month by month. */
export const murabahaStart = ({ division, cost, profit }) =>
  nz([dr("1500", cost, division), dr("2410", profit, division), cr("2400", cost + profit, division)]);
export const murabahaProfit = ({ division, amount }) => [dr("5310", amount, division), cr("2410", amount, division)];
export const loanReceived = ({ division, amount, method }) => [
  dr(cashAccount(method), amount, division),
  cr("2400", amount, division),
];
export const instalmentPaid = ({ division, amount, method }) => [
  dr("2400", amount, division),
  cr(cashAccount(method), amount, division),
];
export const depreciation = ({ division, amount }) => [dr("5300", amount, division), cr("1510", amount, division)];
/** Selling or scrapping an asset: remove its cost and depreciation; any difference is a gain or a loss. */
export function assetDisposed({ division, cost, depreciated, proceeds = 0, method = "transfer" }) {
  const book = cost - depreciated,
    diff = proceeds - book;
  return nz([
    dr(cashAccount(method), proceeds, division),
    dr("1510", depreciated, division),
    dr("5900", diff < 0 ? -diff : 0, division),
    cr("1500", cost, division),
    cr("4900", diff > 0 ? diff : 0, division),
  ]);
}
export const billReceived = ({ division, category, amount }) => [
  dr(EXPENSE_ACCOUNT[category] || "5900", amount, division),
  cr("2000", amount, division),
];
export const billPaid = ({ division, amount, method }) => [
  dr("2000", amount, division),
  cr(cashAccount(method), amount, division),
];
/** Owners' money. in_loan: put in, the company owes it back. in_capital: paid for shares. out: taken out against
 *  their account. dividend: a share of profit. paid_expense: paid a company cost from their own pocket. */
export function ownerMoney({ type, amount, method, category, division }) {
  const cash = cashAccount(method),
    d = division || "group";
  if (type === "in_loan") return [dr(cash, amount, d), cr("2500", amount, d)];
  if (type === "in_capital") return [dr(cash, amount, d), cr("3000", amount, d)];
  if (type === "out") return [dr("2500", amount, d), cr(cash, amount, d)];
  if (type === "dividend") return [dr("3200", amount, d), cr(cash, amount, d)];
  if (type === "paid_expense") return [dr(EXPENSE_ACCOUNT[category] || "5900", amount, d), cr("2500", amount, d)];
  throw new Error("Unknown kind of owner money.");
}
export const moneyMoved = ({ from, to, amount }) => [
  dr(cashAccount(to), amount, "group"),
  cr(cashAccount(from), amount, "group"),
];
export const pettySpend = ({ division, category, amount }) => [
  dr(EXPENSE_ACCOUNT[category] || "5900", amount, division),
  cr("1050", amount, division),
];
export const payrollPaid = ({ division, net }) => [dr("2200", net, division), cr("1010", net, division)];

// ---- Reports (from monthly balance rows: {account, division, month, debit, credit}) ----
const net = (type, d, c) => (type === "asset" || type === "expense" ? d - c : c - d);
function sumBy(rows, f) {
  const m = {};
  for (const r of rows)
    if (f(r)) {
      const e = m[r.account] || (m[r.account] = { debit: 0, credit: 0 });
      e.debit += r.debit || 0;
      e.credit += r.credit || 0;
    }
  return m;
}
export function trialBalance(rows, { upToMonth = "9999-12", division = null } = {}) {
  const m = sumBy(rows, (r) => r.month <= upToMonth && (!division || r.division === division));
  const out = ACCOUNTS.filter((a) => m[a.code]).map((a) => {
    const bal = m[a.code].debit - m[a.code].credit;
    return { code: a.code, name: a.name, type: a.type, debit: bal > 0 ? bal : 0, credit: bal < 0 ? -bal : 0 };
  });
  return { rows: out, debit: out.reduce((s, r) => s + r.debit, 0), credit: out.reduce((s, r) => s + r.credit, 0) };
}
export function profitAndLoss(rows, { from, to, division = null }) {
  const m = sumBy(rows, (r) => r.month >= from && r.month <= to && (!division || r.division === division));
  const pick = (type) =>
    ACCOUNTS.filter((a) => a.type === type && m[a.code]).map((a) => ({
      code: a.code,
      name: a.name,
      amount: net(type, m[a.code].debit, m[a.code].credit),
    }));
  const income = pick("income"),
    expenses = pick("expense"),
    ti = income.reduce((s, r) => s + r.amount, 0),
    te = expenses.reduce((s, r) => s + r.amount, 0);
  return { income, expenses, totalIncome: ti, totalExpenses: te, profit: ti - te };
}
export function balanceSheet(rows, { upToMonth = "9999-12" } = {}) {
  const m = sumBy(rows, (r) => r.month <= upToMonth);
  const pick = (type) =>
    ACCOUNTS.filter((a) => a.type === type && m[a.code]).map((a) => ({
      code: a.code,
      name: a.name,
      amount: net(type, m[a.code].debit, m[a.code].credit),
    }));
  const assets = pick("asset"),
    liabilities = pick("liability"),
    equity = pick("equity");
  const earnings = pick("income").reduce((s, r) => s + r.amount, 0) - pick("expense").reduce((s, r) => s + r.amount, 0);
  const ta = assets.reduce((s, r) => s + r.amount, 0),
    tl = liabilities.reduce((s, r) => s + r.amount, 0),
    te = equity.reduce((s, r) => s + r.amount, 0);
  return {
    assets,
    liabilities,
    equity,
    earnings,
    totalAssets: ta,
    totalLiabilities: tl,
    totalEquity: te + earnings,
    balanced: ta === tl + te + earnings,
  };
}
