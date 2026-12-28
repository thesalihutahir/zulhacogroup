import test from "node:test";
import assert from "node:assert/strict";
import { openPdf, checkStatement, PDF_WORDS } from "../lib/core/statement-pdf.js";
import { statementLines, lineKey } from "../lib/core/records.js";

// Invented statements, laid out the way the banks print them. A piece is [x, y, width, text].
const put = (x, y, text) => [x, y, text.length * 5, text];
const stack = (x, mid, lines) => lines.map((t, i) => put(x, mid + (i - (lines.length - 1) / 2) * 12.7, t));
const HEAD = [
  [46, ["Date"]],
  [144, ["Transaction", "Type"]],
  [374, ["Transaction Ref"]],
  [835, ["Transaction", "Amount"]],
  [905, ["Settlement", "Debit"]],
  [970, ["Settlement", "Credit"]],
  [1035, ["Balance", "Before"]],
  [1100, ["Balance", "After"]],
  [1512, ["Narration"]],
];
const row = (mid, [date, ref, out, inn, before, after, words]) => [
  ...stack(46, mid, date),
  put(374, mid, ref),
  put(905, mid, out),
  put(970, mid, inn),
  put(1035, mid, before),
  put(1100, mid, after),
  ...stack(1512, mid, words),
];
const heading = HEAD.flatMap(([x, t]) => stack(x, 346, t));
const A = [["2026-", "12-", "01T09:", "10:05"], "TRF|a1_CREDIT_0", "0.00", "5,000.00", "0.00", "5,000.00", ["Transfer from ADA"]]; // prettier-ignore
const B = [["2026-", "12-", "02T11:", "20:00"], "TRF|b2_DEBIT_0", "1,200.00", "0.00", "5,000.00", "3,800.00", ["TRANSFER TO", "INK SHOP /TRF|b2|77"]]; // prettier-ignore
const C = [["2026-", "12-", "02T11:", "20:00"], "TRF|b2_DEBIT_1", "20.00", "0.00", "3,800.00", "3,780.00", ["Charge"]]; // prettier-ignore
const top = [put(51, 109, "Account Statement"), put(1258, 224, "Total Debits 1,220.00"), put(1254, 236, "Total Credits 5,000.00")]; // prettier-ignore
/** The second payment starts at the foot of page 1 and ends at the top of page 2. */
const split = () => {
  const b = row(700, B),
    over = b.filter((p) => p[1] > 695);
  return [
    [...top, ...heading, ...row(411, A), ...b.filter((p) => p[1] <= 695)],
    [...over.map(([x, y, w, t]) => [x, y - 655, w, t]), ...row(130, C)],
  ];
};
const read = (pages) => {
  const p = openPdf(pages);
  return { ...p, check: checkStatement(p.read, p.headerRow, p.map), lines: statementLines(p.rows, p.headerRow, p.map) };
};

test("a statement with wrapped cells, and a payment that runs over the page end, is read in full", () => {
  const r = read(split());
  assert.deepEqual(r.lines, [
    { date: "2026-12-01", description: "Transfer from ADA", amount: 5000, balance: 5000, reference: "TRF|a1_CREDIT_0" },
    { date: "2026-12-02", description: "TRANSFER TO INK SHOP", amount: -1200, balance: 3800, reference: "TRF|b2_DEBIT_0" }, // prettier-ignore
    { date: "2026-12-02", description: "Charge", amount: -20, balance: 3780, reference: "TRF|b2_DEBIT_1" },
  ]);
  assert.deepEqual([r.check.ok, r.check.checked], [true, 3]);
});

test("a statement that does not add up is refused", () => {
  const missing = split();
  missing[1] = missing[1].filter((p) => p[1] < 100); // a payment lost: the bank's own totals no longer agree
  assert.equal(read(missing).check.ok, false);
  const wrong = split();
  wrong[0].find((p) => p[3] === "5,000.00" && p[0] === 970)[3] = "500.00";
  assert.ok(read(wrong).check.wrong > 0);
});

test("one line per payment, money in and out, newest first, with page numbers", () => {
  const cols = [40, 130, 330, 420, 510];
  const line = (y, cells) => cells.flatMap((t, i) => (t ? [put(cols[i], y, t)] : []));
  const pages = [
    [
      ["05/12/2026", "Cash paid in at branch", "", "2,000.00", "9,500.00"],
      ["04/12/2026", "Paper and ink", "2,500.00", "", "7,500.00"],
    ],
    [["03/12/2026", "From Musa", "", "10,000.00", "10,000.00"]],
  ].map((rows, n) => [
    ...line(100, ["Date", "Description", "Money Out", "Money In", "Balance"]),
    ...rows.flatMap((r, i) => line(120 + i * 14, r)),
    put(40, 800, `Page ${n + 1} of 2`),
  ]);
  const r = read(pages);
  assert.deepEqual(
    r.lines.map((l) => [l.date, l.description, l.amount]),
    [
      ["2026-12-05", "Cash paid in at branch", 2000],
      ["2026-12-04", "Paper and ink", -2500],
      ["2026-12-03", "From Musa", 10000],
    ]
  );
  assert.equal(r.check.ok, true);
});

test("without a balance column: money out starts a payment too, and only printed totals can prove it", () => {
  const cols = [40, 130, 330, 420];
  const line = (y, cells) => cells.flatMap((t, i) => (t ? [put(cols[i], y, t)] : []));
  const page = [
    ...line(100, ["Date", "Description", "Money Out", "Money In"]),
    ...line(120, ["03/12/2026", "From Musa", "", "10,000.00"]),
    ...line(134, ["04/12/2026", "Paper and ink", "2,500.00", ""]),
    ...line(148, ["05/12/2026", "Cash paid in", "", "2,000.00"]),
  ];
  const r = read([page]);
  assert.deepEqual(
    r.lines.map((l) => [l.date, l.amount]),
    [
      ["2026-12-03", 10000],
      ["2026-12-04", -2500],
      ["2026-12-05", 2000],
    ]
  );
  assert.equal(r.check.ok, false);
  const totals = [put(40, 60, "Total Money Out 2,500.00"), put(40, 74, "Total Money In 12,000.00")];
  assert.equal(read([[...totals, ...page]]).check.ok, true);
});

test("a scan and a PDF that is not a statement say so", () => {
  assert.equal(openPdf([[], []]).error, PDF_WORDS.picture);
  assert.equal(openPdf([[put(40, 100, "Dear customer, your date of birth")]]).error, PDF_WORDS.table);
});

test("the PDF and the CSV of one statement give the same payment once", () => {
  const l = { date: "2026-12-02", amount: -1200, balance: 3800, reference: "", description: "TRANSFER TO INK SHOP" };
  assert.equal(lineKey(l), lineKey({ ...l, description: "Transfer to  Ink-Shop" }));
  assert.notEqual(lineKey(l), lineKey({ ...l, balance: 3780 }));
});
