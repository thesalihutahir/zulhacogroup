// The Monthly books pack as display blocks: the website page and the admin app draw the same thing from these.
// Money in the pack is in kobo.

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** ₦1,234.50 from kobo, always with two decimals. */
export const kobo = (m) =>
  "₦" + (m / 100).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Negatives in brackets, as accountants write them. */
export const signedKobo = (m) => (m < 0 ? `(${kobo(-m)})` : kobo(m));
/** "05 Dec 2026" in Lagos time (the website's fmtDate without the time). */
export const bookDay = (ms) => {
  if (!ms) return "";
  const d = new Date(ms + 3600000);
  return `${String(d.getUTCDate()).padStart(2, "0")} ${SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
const monthName = (m) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

/** "19 Dec 2026 · Customer payment ZG-PR-1 · memo", without repeating the reference the memo already holds. */
export const cashDetails = (e) =>
  [
    bookDay(e.date),
    e.memo && e.ref && e.memo.includes(e.ref) ? e.memo : [`${e.kind}${e.ref ? ` ${e.ref}` : ""}`, e.memo],
  ]
    .flat()
    .filter(Boolean)
    .join(" · ");

const table = (columns, rows, empty) => ({ kind: "table", columns, rows, ...(empty ? { empty } : {}) });
const section = (heading, ...parts) => ({ kind: "section", heading, parts });
const meta = (items) => ({ kind: "meta", items: items.map(([l, v]) => [l, kobo(v)]) });

function profitTable(x) {
  return table(
    ["Account", "Amount"],
    [
      ...x.income.map((r) => [`${r.code} ${r.name}`, kobo(r.amount)]),
      ["Total income", kobo(x.totalIncome)],
      ...x.expenses.map((r) => [`${r.code} ${r.name}`, kobo(r.amount)]),
      ["Total expenses", kobo(x.totalExpenses)],
      [x.profit >= 0 ? "Profit" : "Loss", signedKobo(x.profit)],
    ]
  );
}

/**
 * Blocks for one books pack `b` (liveBooks or a frozen pack) of `month` ("2026-12"):
 * cards {items:[{label, value}]}, section {heading, parts:[table | label | soft | meta]}, label {text}.
 */
export function booksBlocks(b, month) {
  const pm = b.profitMonth;
  const label = monthName(month);
  const out = [
    {
      kind: "cards",
      items: [
        { label: "Income this month", value: kobo(pm.totalIncome) },
        { label: "Expenses this month", value: kobo(pm.totalExpenses) },
        { label: pm.profit >= 0 ? "Profit this month" : "Loss this month", value: signedKobo(pm.profit) },
      ],
    },
    section(
      "Cash book",
      ...(b.cash.length
        ? b.cash.map((c) => ({
            ...table(
              ["Date and details", "In", "Out", "Balance"],
              c.entries.map((e) => [
                cashDetails(e),
                e.in ? kobo(e.in) : "",
                e.out ? kobo(e.out) : "",
                signedKobo(e.balance),
              ]),
              "No movement this month"
            ),
            label: `${c.name}: opening ${signedKobo(c.opening)}, closing ${signedKobo(c.closing)}`,
          }))
        : [{ kind: "soft", text: "No money moved this month." }])
    ),
    section(
      "Sales day book",
      table(
        ["Date and details", "Net", "VAT", "Total"],
        b.sales.map((s) => [
          `${bookDay(s.date)} · ${s.kind}${s.ref ? ` ${s.ref}` : ""}`,
          signedKobo(s.net),
          s.vat ? kobo(s.vat) : "",
          signedKobo(s.gross),
        ]),
        "No sales this month"
      )
    ),
    section(
      "Expenses book",
      table(
        ["Date and details", "Account", "Amount"],
        b.expenses.map((e) => [`${bookDay(e.date)} · ${e.memo || e.kind}`, e.accountName, signedKobo(e.amount)]),
        "No expenses this month"
      )
    ),
    section(
      "Debtors (what customers owe)",
      meta([
        ["Owed at the start", b.debtors.opening],
        ["Invoiced", b.debtors.invoiced],
        ["Received", b.debtors.received],
        ["Owed at the end", b.debtors.closing],
      ])
    ),
  ];
  const cr = b.creditors;
  if (cr && (cr.opening || cr.billed || cr.closing))
    out.push(
      section(
        "Creditors (what we owe suppliers)",
        meta([
          ["Owed at the start", cr.opening],
          ["New bills", cr.billed],
          ["Paid", cr.paid],
          ["Owed at the end", cr.closing],
        ])
      )
    );
  if (b.payroll.length)
    out.push(
      section(
        "Payroll",
        table(
          ["Pay run", "Cost to company", "Paid"],
          b.payroll.map((p) => [
            `${bookDay(p.date)} · ${p.ref || p.kind}`,
            p.gross ? kobo(p.gross) : "",
            p.paid ? kobo(p.paid) : "",
          ])
        )
      )
    );
  out.push(
    section("Profit and loss, this month", profitTable(pm)),
    section(`Profit and loss, ${month.slice(0, 4)} to date`, profitTable(b.profitYear)),
    section(
      `Trial balance at ${label}`,
      table(
        ["Account", "Debit", "Credit"],
        [
          ...b.trialBalance.rows.map((r) => [
            `${r.code} ${r.name}`,
            r.debit ? kobo(r.debit) : "",
            r.credit ? kobo(r.credit) : "",
          ]),
          ["Total", kobo(b.trialBalance.debit), kobo(b.trialBalance.credit)],
        ]
      )
    )
  );
  const bs = b.balanceSheet;
  if (bs)
    out.push(
      section(
        `Balance sheet at ${label}`,
        table(
          ["", "Amount"],
          [
            ...bs.assets.map((r) => [`${r.code} ${r.name}`, signedKobo(r.amount)]),
            ["Total assets", signedKobo(bs.totalAssets)],
            ...bs.liabilities.map((r) => [`${r.code} ${r.name}`, signedKobo(r.amount)]),
            ["Total liabilities", signedKobo(bs.totalLiabilities)],
            ...bs.equity.map((r) => [`${r.code} ${r.name}`, signedKobo(r.amount)]),
            ["Profit to date", signedKobo(bs.earnings)],
            ["Total equity", signedKobo(bs.totalEquity)],
          ]
        )
      )
    );
  if (b.general.length)
    out.push(
      section(
        "General journal",
        table(
          ["Entry", "Debit", "Credit"],
          b.general.flatMap((j) => [
            [`${bookDay(j.date)} · ${j.kind}${j.ref ? ` ${j.ref}` : ""}${j.reversed ? " (reversed)" : ""}`, "", ""],
            ...j.lines.map((l) => [
              `    ${l.account} ${l.name} · ${l.division}`,
              l.debit ? kobo(l.debit) : "",
              l.credit ? kobo(l.credit) : "",
            ]),
          ])
        )
      )
    );
  out.push({
    kind: "label",
    text:
      "Made from the ledger on this system. Books start officially on 1 January 2027; earlier figures are opening " +
      "balances. Your accountant should review the chart of accounts before you rely on these for tax or audit.",
  });
  return out;
}
