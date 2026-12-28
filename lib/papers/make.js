// Our records as papers: plain data that lib/papers/layout.js draws. Pure: no database, so the tests can use it.
import { DOC_NAMES, DOC_TYPES, contactFor, docFileName, refFor, typeOf, worldOf } from "../core/doc-sheet.js";
import { moneyText } from "../core/finance-view.js";
import { bookDay } from "../core/books-view.js";
import { naira } from "../format.js";

/** What every paper starts from: whose colours, how to reach us, the file's name. */
export function basics(division, company, nameParts) {
  const w = worldOf(division),
    own = w !== "group";
  return {
    world: own ? w : "company",
    contact: {
      ...contactFor(w, company),
      rc: company.rc,
      company: own ? `${DOC_NAMES[w]} is a division of ${company.legal}` : company.legal,
    },
    file: docFileName(null, [DOC_NAMES[w], ...nameParts]),
  };
}
const minus = (v) => (typeof v === "number" ? (v < 0 ? `−${naira(-v)}` : naira(v)) : String(v ?? ""));
const MARK = { receipt: "green", credit: "red", transfer: "accent" };
const BIG = ["quotation", "invoice", "statement"];

/** A customer paper from the same document the screen shows (lib/doc-parts.js): A4 for quotes, invoices and customer
 *  statements, half a page for the rest. */
export function letterPaper(doc, company) {
  const type = doc.type || typeOf(doc.title),
    number = refFor(doc.number, doc.boxes || [], doc.title, doc.subtitle);
  return {
    shape: "letter",
    size: BIG.includes(type) ? "a4" : "a5",
    ...basics(doc.division, company, [doc.title, number]),
    mark: MARK[type] || null,
    title: doc.title,
    lead: doc.lead,
    panel: { qr: doc.qr, kv: doc.panel, to: doc.to },
    boxes: doc.boxes,
    card: doc.card,
    side: doc.side && {
      label: doc.side.label,
      steps: doc.side.steps,
      rows: doc.side.lines.map(([k, v]) => [k, v, /^account (no|number)/i.test(k)]),
    },
    table: doc.rows?.length
      ? { columns: doc.columns || ["Description", "Qty", "Unit price", "Amount"], left: doc.left, rows: doc.rows }
      : null,
    note: doc.notes ? { title: doc.noteTitle || "Note", text: doc.notes } : null,
    totals: (doc.totals || []).map(([k, v, s]) => [k, minus(v), s]),
    sign: doc.sign,
    stamp: doc.stamp ?? DOC_TYPES[type]?.stamp,
    foot: { thanks: doc.thanks, terms: doc.terms, ref: doc.ref || number },
  };
}

/** A payslip. pay: { name, position, label, payDate, bank, earnings, deductions (rows of text), gross, taken, net, url } */
export const payslipPaper = (p, company) => ({
  shape: "payslip",
  size: "a5l",
  ...basics("group", company, ["Payslip", p.name, p.label]),
  title: "Payslip",
  period: p.label,
  facts: [
    ["Employee", p.name],
    ["Position", p.position],
    ["Pay date", p.payDate],
    ["Paid into", p.bank],
  ],
  qr: { url: p.url },
  tables: [
    { columns: ["Earnings", "Amount"], rows: [...p.earnings, { cells: ["Gross pay", p.gross], total: "line" }] },
    {
      columns: ["Deductions", "Amount"],
      rows: [...p.deductions, { cells: ["Total deductions", p.taken], total: "line" }],
    },
  ],
  note: {
    title: "Private and confidential",
    text: "Scan the code to check this payslip is genuine. The amounts are not shown there.",
  },
  totals: [["Net pay", p.net, true]],
  foot: { ref: `Payslip, ${p.label}` },
});

/* ---- Statements ---- */
const SIGN = ["Prepared by", "Checked by", "Approved by"];
const acct = (r) => `${r.code} ${r.name}`.trim();
const line = (...cells) => ({ cells, total: "line" });
const block = (...cells) => ({ cells, total: "block" });
const plain = (head, rows, label, total) => ({
  columns: [head, "Amount"],
  rows: [...rows.map((r) => [acct(r), moneyText(r.amount)]), line(label, moneyText(total))],
});
/** Accounts of two periods side by side, with the change. */
function compare(now, before) {
  const codes = [...new Set([...now, ...before].map((r) => r.code))].sort(),
    of = (list, c) => list.find((r) => r.code === c);
  return codes.map((c) => {
    const a = of(now, c)?.amount || 0,
      b = of(before, c)?.amount || 0;
    return [acct(of(now, c) || of(before, c)), a ? moneyText(a) : "–", b ? moneyText(b) : "–", moneyText(a - b)];
  });
}
/** Profit and loss parts; `prev` { pl, label } adds the period before and the change. */
export function profitTables(pl, label, prev) {
  const word = pl.profit >= 0 ? "Profit" : "Loss";
  if (!prev)
    return [
      plain("Income", pl.income, "Total income", pl.totalIncome),
      (() => {
        const t = plain("Expenses", pl.expenses, "Total expenses", pl.totalExpenses);
        return { ...t, rows: [...t.rows, block(word, moneyText(pl.profit))] };
      })(),
    ];
  const b = prev.pl,
    three = (k, x, y) => [k, moneyText(x), moneyText(y), moneyText(x - y)];
  return [
    {
      columns: ["Income", label, prev.label, "Change"],
      rows: [...compare(pl.income, b.income), line(...three("Total income", pl.totalIncome, b.totalIncome))],
    },
    {
      columns: ["Expenses", label, prev.label, "Change"],
      rows: [
        ...compare(pl.expenses, b.expenses),
        line(...three("Total expenses", pl.totalExpenses, b.totalExpenses)),
        block(...three(pl.profit < 0 && b.profit < 0 ? "Loss" : "Profit", pl.profit, b.profit)),
      ],
    },
  ];
}
export const trialTable = (tb) => ({
  columns: ["Account", "Debit", "Credit"],
  rows: [
    ...tb.rows.map((r) => [acct(r), r.debit ? moneyText(r.debit) : "", r.credit ? moneyText(r.credit) : ""]),
    block("Total", moneyText(tb.debit), moneyText(tb.credit)),
  ],
});
export function balanceTables(bs) {
  const equity = plain(
    "Equity",
    [...bs.equity, { code: "", name: "Profit to date", amount: bs.earnings }],
    "Total equity",
    bs.totalEquity
  );
  return [
    plain("Assets", bs.assets, "Total assets", bs.totalAssets),
    plain("Liabilities", bs.liabilities, "Total liabilities", bs.totalLiabilities),
    {
      ...equity,
      rows: [...equity.rows, block("Liabilities and equity", moneyText(bs.totalLiabilities + bs.totalEquity))],
    },
  ];
}
const cardsFor = (pl, prev) =>
  [
    ["Income", "totalIncome"],
    ["Expenses", "totalExpenses"],
    [pl.profit >= 0 ? "Profit" : "Loss", "profit"],
  ].map(([k, key]) => [k, moneyText(pl[key]), prev ? `${prev.label}: ${moneyText(prev.pl[key])}` : ""]);

/** Profit and loss, trial balance or balance sheet, from loadStatement (lib/finance-page.js). */
export function statementPaper(s, company) {
  const { pl, tb, bs } = s,
    title = s.sheet.title,
    lead = pl ? s.periodLabel : `At the end of ${s.toLabel}`;
  const part = {
    title,
    lead,
    facts: [
      ["For", s.scope],
      ["Prepared", s.preparedOn],
      ["Status", s.closed ? "Month closed" : "Still open"],
    ],
    sign: SIGN,
  };
  if (pl) {
    part.cards = cardsFor(pl, s.prev);
    part.tables = profitTables(pl, s.short || "This period", s.prev);
    if (s.byDivision?.length)
      part.tables.push({
        heading: "By division",
        columns: ["Division", "Income", "Expenses", "Profit"],
        rows: s.byDivision.map((d) => [d.name, moneyText(d.income), moneyText(d.expenses), moneyText(d.profit)]),
      });
  } else if (tb) {
    part.tables = [trialTable(tb)];
    part.note = tb.debit === tb.credit ? "Debits equal credits." : "OUT OF BALANCE: debits do not equal credits.";
  } else {
    part.tables = balanceTables(bs);
    if (!bs.balanced) part.note = "OUT OF BALANCE: assets do not equal liabilities plus equity.";
  }
  return {
    shape: "report",
    size: "a4",
    ...basics(s.division, company, [title, lead.replace("At the end of ", "")]),
    parts: [part],
    foot: {
      terms: pl
        ? "Income is counted when an invoice is issued. Expenses are counted when they are marked paid."
        : bs
          ? "Assets equal liabilities plus equity."
          : "Every account in the books with its balance.",
      ref: `${title}, ${lead.replace("At the end of ", "")}`,
    },
  };
}

/* ---- The monthly books ---- */
const some = (v) => (v ? moneyText(v) : "");
const words = (e) => (e.memo && e.ref && e.memo.includes(e.ref) ? e.memo : e.memo || e.kind);
/** The books of a month (lib/core/books.js) as one paper; `book` leaves only one of them. */
export function booksPaper({ pack: b, month, scope, division, prepared, check }, company, book = "") {
  const facts = [
    ["For", scope],
    ["Status", prepared ? "Frozen at month end" : "Live, not frozen yet"],
    ...(check ? [["Check code", check]] : []),
  ];
  const wide = (title, lead, table, extra = {}) => ({ size: "a4l", title, lead, facts, tables: [table], ...extra }),
    tall = (title, lead, tables, extra = {}) => ({ size: "a4", title, lead, facts, tables, ...extra });
  const pm = b.profitMonth,
    owing = (title, x, rows) => ({ columns: [title, "Amount"], rows: rows.map(([k, key]) => [k, moneyText(x[key])]) });
  const parts = {
    summary: [
      tall(
        "Monthly books",
        month,
        [
          owing("What customers owe us", b.debtors, [
            ["Owed at the start", "opening"],
            ["Invoiced", "invoiced"],
            ["Received", "received"],
            ["Owed at the end", "closing"],
          ]),
          ...(b.creditors
            ? [
                owing("What we owe suppliers", b.creditors, [
                  ["Owed at the start", "opening"],
                  ["New bills", "billed"],
                  ["Paid", "paid"],
                  ["Owed at the end", "closing"],
                ]),
              ]
            : []),
        ],
        {
          cards: cardsFor(pm),
          note: b.balanced ? "The trial balance agrees." : "OUT OF BALANCE: the trial balance does not agree.",
          sign: SIGN,
        }
      ),
    ],
    cash: b.cash.length
      ? b.cash.map((c) =>
          wide("Cash and bank book", `${c.name}, ${month}`, {
            columns: ["Date", "Reference", "Details", "Money in", "Money out", "Balance"],
            left: [0, 1, 2],
            rows: [
              ["", "", "Opening balance", "", "", moneyText(c.opening)],
              ...c.entries.map((e) => [
                bookDay(e.date),
                e.ref,
                words(e),
                some(e.in),
                some(e.out),
                moneyText(e.balance),
              ]),
              block("", "", "Closing balance", moneyText(c.totalIn), moneyText(c.totalOut), moneyText(c.closing)),
            ],
          })
        )
      : [wide("Cash and bank book", month, { columns: ["Details"], rows: [], empty: "No money moved this month" })],
    sales: [
      wide("Sales book", month, {
        columns: ["Date", "Reference", "Details", "Before VAT", "VAT", "Total"],
        left: [0, 1, 2],
        rows: b.sales.length
          ? [
              ...b.sales.map((s) => [
                bookDay(s.date),
                s.ref,
                words(s),
                moneyText(s.net),
                some(s.vat),
                moneyText(s.gross),
              ]),
              block("", "", "Total", ...["net", "vat", "gross"].map((k) => moneyText(add(b.sales, k)))),
            ]
          : [],
        empty: "No sales this month",
      }),
    ],
    expenses: [
      wide("Expenses book", month, {
        columns: ["Date", "Reference", "Details", "Account", "Amount"],
        left: [0, 1, 2, 3],
        rows: b.expenses.length
          ? [
              ...b.expenses.map((e) => [bookDay(e.date), e.ref, words(e), e.accountName, moneyText(e.amount)]),
              block("", "", "Total", "", moneyText(add(b.expenses, "amount"))),
            ]
          : [],
        empty: "No expenses this month",
      }),
    ],
    payroll: b.payroll.length
      ? [
          wide("Payroll summary", month, {
            columns: ["Date", "Reference", "Details", "Cost to the company", "Paid out"],
            left: [0, 1, 2],
            rows: b.payroll.map((p) => [bookDay(p.date), p.ref, words(p), some(p.gross), some(p.paid)]),
          }),
        ]
      : [],
    profit: [
      tall("Profit and loss", month, profitTables(pm)),
      tall("Profit and loss", `${b.month.slice(0, 4)} up to ${month}`, profitTables(b.profitYear)),
    ],
    trial: [tall("Trial balance", `At the end of ${month}`, [trialTable(b.trialBalance)])],
    balance: b.balanceSheet ? [tall("Balance sheet", `At the end of ${month}`, balanceTables(b.balanceSheet))] : [],
    general: b.general.length
      ? [
          wide("General journal", month, {
            columns: ["Date", "Details", "Account", "Division", "Debit", "Credit"],
            left: [0, 1, 2, 3],
            rows: b.general.flatMap((j) =>
              j.lines.map((l, i) => [
                i ? "" : bookDay(j.date),
                i ? "" : `${words(j)}${j.reversed ? " (reversed)" : ""}`,
                `${l.account} ${l.name}`,
                l.division === "group" ? "Head office" : DOC_NAMES[l.division] || l.division,
                some(l.debit),
                some(l.credit),
              ])
            ),
          }),
        ]
      : [],
  };
  const chosen = book && parts[book]?.length ? parts[book] : book ? parts.summary : Object.values(parts).flat();
  return {
    shape: "report",
    size: chosen[0].size,
    ...basics(division, company, [book ? chosen[0].title : "Monthly books", month]),
    parts: chosen,
    foot: {
      terms: prepared ? "Frozen when the month was closed. Corrections appear as new entries." : "Live from the books.",
      ref: `Monthly books, ${month}`,
    },
  };
}
const add = (rows, k) => rows.reduce((t, r) => t + (Number(r[k]) || 0), 0);

/** A division's monthly report, from loadReport (lib/reports-page.js). */
export const reportPaper = (r, company) => {
  const p = Object.fromEntries(r.sheet.panel);
  return {
    shape: "report",
    size: "a4",
    ...basics(r.division, company, ["Monthly report", p.Month]),
    parts: [
      {
        title: "Monthly report",
        lead: p.Month,
        facts: [
          ["Division", p.Division],
          ["Status", p.Status],
          ["Numbers", p.Numbers],
        ],
        tables: [
          { columns: r.table.columns, rows: r.table.rows },
          ...[
            ["What the division says", r.comment],
            ["What the directors say", r.reviewComment],
          ]
            .filter(([, t]) => t)
            .map(([heading, text]) => ({ columns: [heading], rows: text.split(/\n+/).map((x) => [x]) })),
        ],
        sign: ["Prepared by", "Reviewed by"],
      },
    ],
    foot: { terms: "For use inside the company.", ref: `Monthly report, ${p.Month}` },
  };
};

/** Any list or register, sideways: { title, lead, facts, columns, left, rows, sign, private, terms, name }. */
export const listPaper = (l, company) => ({
  shape: "report",
  size: "a4l",
  ...basics(l.division, company, [l.title, l.name || (l.lead || "").replace(/^At /, "")]),
  parts: [
    {
      title: l.title,
      lead: l.lead,
      facts: l.facts,
      tables: [{ columns: l.columns, left: l.left, rows: l.rows, empty: l.empty || "Nothing recorded yet" }],
      sign: l.sign === false ? null : SIGN,
    },
  ],
  foot: {
    thanks: l.private ? "Private and confidential" : null,
    terms: l.terms,
    ref: `${l.title}, ${l.name || (l.lead || "").replace(/^At /, "")}`,
  },
});
/** Adds the last, solid line: `sums` are the columns to add up, as { column: total text }. */
export const totalRow = (columns, sums) => block(...columns.map((_, i) => (i ? (sums[i] ?? "") : "Total")));

/* ---- The roll printer: slips and labels ---- */
/** The counter slip for one payment. */
export const slipPaper = (s, company) => {
  const b = basics(s.division, company, ["Slip", s.number]);
  return {
    shape: "slip",
    ...b,
    head: [b.contact.address, b.contact.phones.join(", "), b.contact.web],
    facts: [
      ["Receipt", s.number, true],
      ["Date", s.when],
      ["Customer", s.name],
    ],
    items: s.items.map((i) => ({
      name: i.description,
      sub: `${i.qty} × ${naira(i.unitPrice)}`,
      amount: naira(i.qty * i.unitPrice),
    })),
    totals: [
      ...(s.vat ? [["VAT", naira(s.vat)]] : []),
      [s.partial ? "This invoice" : "Total", naira(s.total)],
      ...(s.before > 0 ? [["Paid before", naira(s.before)]] : []),
      [`PAID, ${s.method.toLowerCase().replace(/^pos/, "POS")}`, naira(s.amount), "big"],
      s.left > 0
        ? [s.partial ? "Still to pay on this job" : "Still to pay", naira(s.left), true]
        : ["Nothing left to pay", "", true],
    ],
    qr: { url: s.url },
    code: s.code,
    note: s.code
      ? "Bring this slip or the code to collect your job."
      : "Thank you. Scan to check this slip is genuine.",
  };
};
export const labelPaper = (l, packages, company) => ({
  shape: "label",
  ...basics(l.world, company, ["Label", l.ref]),
  packages,
  ref: l.ref,
  url: l.url,
  lines: l.lines,
  note: "Scan to open the job, see what is left to pay and hand it over.",
});
