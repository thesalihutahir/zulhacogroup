// Finance overview figures, computed from the ledger's monthly balance rows (amounts in kobo).
import { ACCOUNT } from "./ledger.js";

export const CASH_ACCOUNTS = ["1000", "1010", "1020", "1050"];
const typeOf = (code) => ACCOUNT[code]?.type;
/** Spending groups for the overview, in colour order. */
export const SPEND_GROUPS = [
  { id: "materials", name: "Printing and materials", accounts: ["5000", "5010", "5020", "5040"] },
  { id: "staff", name: "Pay", accounts: ["5100", "5110", "6010", "6020", "6030"] },
  { id: "premises", name: "Rent, power and repairs", accounts: ["5200", "5210", "5260", "6100", "6110", "6180"] },
  { id: "transport", name: "Transport and delivery", accounts: ["5220", "5030", "6150"] },
  { id: "marketing", name: "Marketing", accounts: ["5230", "6140"] },
  { id: "other", name: "Everything else", accounts: [] },
];
const groupOf = (code) => (SPEND_GROUPS.find((g) => g.accounts.includes(code)) || SPEND_GROUPS.at(-1)).id;

/** Month strings "YYYY-MM" from `from` to `to`, inclusive. */
export function monthRange(from, to) {
  const out = [];
  let [y, m] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}
export const shiftMonth = (month, by) => {
  const [y, m] = month.split("-").map(Number),
    d = new Date(Date.UTC(y, m - 1 + by, 1));
  return d.toISOString().slice(0, 7);
};

/** The period a preset covers, and the equally long period just before it (for the change figures). */
export function periodFor(preset, now) {
  const len = { month: 1, quarter: 3, half: 6, year: 12 }[preset] || 1;
  const to = now,
    from = shiftMonth(now, -(len - 1));
  return { preset, from, to, prevFrom: shiftMonth(from, -len), prevTo: shiftMonth(from, -1), months: len };
}

function totals(rows, from, to, division) {
  let income = 0,
    expenses = 0;
  for (const r of rows) {
    if (r.month < from || r.month > to || (division && r.division !== division)) continue;
    const t = typeOf(r.account),
      d = r.debit || 0,
      c = r.credit || 0;
    if (t === "income") income += c - d;
    else if (t === "expense") expenses += d - c;
  }
  return { income, expenses, profit: income - expenses };
}
const cashThrough = (rows, month, division) =>
  rows.reduce(
    (s, r) =>
      CASH_ACCOUNTS.includes(r.account) && r.month <= month && (!division || r.division === division)
        ? s + (r.debit || 0) - (r.credit || 0)
        : s,
    0
  );

/** Percentage change, or null when there is nothing to compare with. */
export const change = (now, before) =>
  before === 0 ? null : Math.round(((now - before) / Math.abs(before)) * 1000) / 10;

/**
 * Everything the overview shows.
 * kpis: balance (cash and bank, Paystack included, at the end of the period), income, expenses, profit, each with the previous period.
 * trend: income and expenses for each of the last `trendMonths` months. breakdown: spending in the period by fixed group (stable colours).
 */
export function financeOverview(rows, { period, division = null, trendMonths = 12 }) {
  const cur = totals(rows, period.from, period.to, division),
    prev = totals(rows, period.prevFrom, period.prevTo, division);
  const balance = cashThrough(rows, period.to, division),
    prevBalance = cashThrough(rows, period.prevTo, division);
  const trend = monthRange(shiftMonth(period.to, -(trendMonths - 1)), period.to).map((m) => ({
    month: m,
    ...totals(rows, m, m, division),
  }));
  const spend = Object.fromEntries(SPEND_GROUPS.map((g) => [g.id, 0]));
  for (const r of rows) {
    if (
      r.month < period.from ||
      r.month > period.to ||
      (division && r.division !== division) ||
      typeOf(r.account) !== "expense"
    )
      continue;
    spend[groupOf(r.account)] += (r.debit || 0) - (r.credit || 0);
  }
  // Fixed groups in a fixed order, so each group keeps its colour whatever the period or division.
  const breakdown = SPEND_GROUPS.map((g, i) => ({
    code: g.id,
    name: g.name,
    slot: i + 1,
    amount: Math.max(0, spend[g.id]),
  })).filter((g) => g.amount > 0);
  return {
    kpis: {
      balance: { value: balance, change: change(balance, prevBalance) },
      income: { value: cur.income, change: change(cur.income, prev.income) },
      expenses: { value: cur.expenses, change: change(cur.expenses, prev.expenses) },
      profit: { value: cur.profit, change: change(cur.profit, prev.profit) },
    },
    trend,
    breakdown,
    totalSpend: breakdown.reduce((s, p) => s + p.amount, 0),
  };
}

/** Net effect of a journal on cash and bank (kobo): positive is money in, negative money out, 0 if it does not touch cash. */
export function cashEffect(journal, division = null) {
  return (journal.lines || []).reduce(
    (s, l) =>
      CASH_ACCOUNTS.includes(l.account) && (!division || (l.division || "group") === division)
        ? s + (l.debit || 0) - (l.credit || 0)
        : s,
    0
  );
}
