// Pure helpers that turn finance figures into what the website and the app both show.
import { naira } from "../format.js";

/** Kobo as money; negative figures in brackets so they still read as negative on a black-and-white print. */
export const moneyText = (n) => (n < 0 ? `(${naira(-n / 100)})` : naira(n / 100));
/** Whole naira, rounded, as on the overview cards. */
export const wholeNaira = (n) => "₦" + Math.round(n).toLocaleString("en-NG");
export const monYear = (m) =>
  new Date(`${m}-01T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

const table = (head, rows, total, label) => ({
  kind: "table",
  columns: [head, "Amount"],
  rows: [
    ...rows.map((r) => [`${r.code} ${r.name}`.trim(), moneyText(r.amount)]),
    ...(total !== undefined ? [[label, moneyText(total)]] : []),
  ],
  totalRows: total !== undefined ? [rows.length] : [],
});

/** A statement's body as plain blocks: tables (P&L look), a totals block and a check badge. */
export function statementBlocks({ pl, tb, bs, byDivision }) {
  if (pl) {
    return [
      table("Income", pl.income, pl.totalIncome, "Total income"),
      table("Expenses", pl.expenses, pl.totalExpenses, "Total expenses"),
      { kind: "totals", totals: [[pl.profit >= 0 ? "Profit" : "Loss", moneyText(pl.profit), true]] },
      ...(byDivision?.length
        ? [
            {
              kind: "table",
              heading: "By division",
              columns: ["Division", "Income", "Expenses", "Profit"],
              rows: byDivision.map((d) => [d.name, moneyText(d.income), moneyText(d.expenses), moneyText(d.profit)]),
              totalRows: [],
            },
          ]
        : []),
    ];
  }
  if (tb) {
    return [
      {
        kind: "table",
        columns: ["Account", "Debit", "Credit"],
        rows: [
          ...tb.rows.map((r) => [
            `${r.code} ${r.name}`,
            r.debit ? moneyText(r.debit) : "",
            r.credit ? moneyText(r.credit) : "",
          ]),
          ["Total", moneyText(tb.debit), moneyText(tb.credit)],
        ],
        totalRows: [tb.rows.length],
      },
      tb.debit === tb.credit
        ? { kind: "badge", tone: "success", label: "Debits equal credits" }
        : { kind: "badge", tone: "danger", label: "Out of balance" },
    ];
  }
  if (bs) {
    return [
      table("Assets", bs.assets, bs.totalAssets, "Total assets"),
      table("Liabilities", bs.liabilities, bs.totalLiabilities, "Total liabilities"),
      table(
        "Equity",
        [...bs.equity, { code: "", name: "Profit to date", amount: bs.earnings }],
        bs.totalEquity,
        "Total equity"
      ),
      bs.balanced
        ? { kind: "badge", tone: "success", label: "Assets equal liabilities plus equity" }
        : { kind: "badge", tone: "danger", label: "Out of balance" },
    ];
  }
  return [];
}

/** One budget line on the overview: the bar, its colour and the warning under it. */
export function budgetLine(b) {
  const pct = b.budget ? (b.spent / b.budget) * 100 : 0,
    over = pct > 100,
    near = !over && pct >= 85;
  return {
    ...b,
    pct: Math.min(100, pct),
    tone: over ? "danger" : near ? "warning" : "primary",
    spentText: wholeNaira(b.spent),
    budgetText: wholeNaira(b.budget),
    note: over ? `Over budget by ${wholeNaira(b.spent - b.budget)}` : near ? `${Math.round(pct)}% used` : null,
  };
}
