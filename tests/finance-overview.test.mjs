import test from "node:test";
import assert from "node:assert/strict";
import { monthRange, shiftMonth } from "../lib/core/finance-overview.js";
import { incomeSummary, incomeView } from "../lib/core/income-view.js";
import { candidates, surePairs, matchView } from "../lib/core/bank-match.js";
import { monthToClose, closeProblem, closedMonths } from "../lib/core/month-end.js";
import { invoiceIssue, customerPayment, expensePaid, EXPENSE_ACCOUNT, ACCOUNT } from "../lib/core/ledger.js";
import { ownLimit, withinOwnLimit, spendStep } from "../lib/core/approvals.js";
import { spendDivision } from "../lib/core/spend.js";
import { EXPENSE_CATEGORIES } from "../lib/constants.js";

test("months", () => {
  assert.deepEqual(monthRange("2026-11", "2027-02"), ["2026-11", "2026-12", "2027-01", "2027-02"]);
  assert.equal(shiftMonth("2027-01", -1), "2026-12");
});

const rows = (month, lines) =>
  lines.map((l) => ({ month, account: l.account, division: l.division || "group", debit: l.debit, credit: l.credit }));

test("came in is what customers paid, not what was billed", () => {
  const book = [
    ...rows("2026-12", invoiceIssue({ division: "prints", net: 100000 })),
    ...rows("2026-12", customerPayment({ division: "prints", amount: 60000, method: "transfer" })),
    ...rows("2026-12", expensePaid({ division: "group", category: "Rent", amount: 15000, method: "transfer" })),
    ...rows(
      "2026-12",
      expensePaid({ division: "prints", category: "Outsourced printing", amount: 5000, method: "cash" })
    ),
    ...rows("2026-11", customerPayment({ division: "prints", amount: 7000, method: "cash", toDeposits: true })),
  ];
  const s = incomeSummary(book, { from: "2026-12", to: "2026-12" });
  assert.deepEqual([s.came, s.went, s.left], [60000, 20000, 40000]);
  assert.deepEqual(
    s.groups.map((g) => [g.id, g.amount]),
    [
      ["printing", 5000],
      ["rent", 15000],
    ]
  );
  // One division sees only its own figures.
  assert.equal(incomeSummary(book, { from: "2026-12", to: "2026-12", divisions: ["prints"] }).went, 5000);
  const year = incomeView(book, { now: "2026-12", period: "year" });
  assert.equal(year.came, 670);
  assert.deepEqual(
    year.periods.map((p) => p.label),
    ["December", "November", "This year"]
  );
});

test("every kind of spending has an open account and a division", () => {
  for (const c of EXPENSE_CATEGORIES) assert.ok(ACCOUNT[EXPENSE_ACCOUNT[c]] && !ACCOUNT[EXPENSE_ACCOUNT[c]].retired, c);
  assert.equal(spendDivision("Materials and supplies"), "prints");
  assert.equal(spendDivision("Rent"), "group");
  assert.equal(spendDivision("Rent", ["prints"]), "prints");
});

test("what a person may spend without asking", () => {
  const opts = { activeDirectors: 2, limits: { eitherDirectorUpTo: 50000, cfoUpTo: 250000 } },
    boss = { director: true, active: true },
    staff = { active: true };
  assert.equal(ownLimit(boss, opts), 50000);
  assert.equal(ownLimit(staff, opts), 0);
  assert.equal(ownLimit(boss, { ...opts, activeDirectors: 0 }), 0);
  assert.equal(withinOwnLimit({ amount: 50000, category: "Rent", paidFrom: "cash" }, boss, opts), true);
  assert.equal(withinOwnLimit({ amount: 50001, category: "Rent", paidFrom: "cash" }, boss, opts), false);
  assert.equal(withinOwnLimit({ amount: 100, category: "Equipment", paidFrom: "cash" }, boss, opts), false);
  assert.equal(withinOwnLimit({ amount: 100, category: "Rent", paidFrom: "jaiz" }, boss, opts), false);
  assert.equal(spendStep({ amount: 100, category: "Rent", paidFrom: "jaiz" }), "both");
});

const line = (id, date, amount, description, x = {}) => ({ id, date, amount, description, matched: null, ...x });
const entry = (id, date, naira, name, x = {}) => ({ id, date, amountKobo: naira * 100, name, memo: "", ...x });

test("bank lines find their likeliest entry and never a different amount", () => {
  const books = [
    entry("a", "2026-12-20", 30000, "Musa Ali"),
    entry("b", "2026-12-26", 30000, "Kano Traders, banner"),
    entry("c", "2026-12-26", 30001, "Kano Traders"),
    entry("d", "2026-12-26", -30000, "Kano Traders"),
  ];
  const l = line("1", "2026-12-26", 30000, "TRF FROM KANO TRADERS LTD");
  assert.deepEqual(
    candidates(l, books).map((e) => e.id),
    ["b", "a"]
  );
  assert.deepEqual(
    candidates({ ...l, not: ["b"] }, books).map((e) => e.id),
    ["a"]
  );
});

test("only certain pairs are matched without a person", () => {
  const kano = entry("b", "2026-12-26", 30000, "Kano Traders"),
    l = line("1", "2026-12-26", 30000, "KANO TRADERS LTD");
  assert.deepEqual(surePairs([l], [kano]), [["1", "b"]]);
  assert.deepEqual(surePairs([l], [{ ...kano, name: "Someone else" }]), []);
  assert.deepEqual(surePairs([l, line("2", "2026-12-27", 30000, "KANO TRADERS LTD")], [kano]), []);
  assert.deepEqual(surePairs([l], [kano, entry("z", "2026-12-25", 30000, "Kano Traders")]), []);
  assert.deepEqual(surePairs([line("1", "2026-12-20", 30000, "KANO TRADERS")], [kano]), []);
});

test("the match page: what is left, what is done and what the bank does not show", () => {
  const v = matchView(
    [
      line("1", "2026-12-10", 500, "Diesel", { matched: "m" }),
      line("2", "2026-12-26", 12000, "Transfer from 0033"),
      line("3", "2026-12-25", -53, "SMS charge"),
      line("4", "2026-12-26", 30000, "KANO"),
    ],
    [
      entry("m", "2026-12-10", 500, "Diesel"),
      entry("k", "2026-12-26", 30000, "Kano"),
      entry("x", "2026-12-12", 900, "Lost"),
    ]
  );
  assert.deepEqual(
    v.left.map((l) => [l.id, !!l.match, l.charge]),
    [
      ["4", true, false],
      ["2", false, false],
      ["3", false, true],
    ]
  );
  assert.deepEqual([v.matched.n, v.matched.total], [1, 500]);
  assert.deepEqual(
    v.missing.map((e) => e.id),
    ["x"]
  );
});

test("months close one after another, once over and matched", () => {
  const s = { lockedThrough: "2026-11", firstMonth: "2026-10" };
  assert.equal(monthToClose({ ...s, now: "2026-12" }), "2026-12");
  assert.equal(monthToClose({ firstMonth: "2026-10", now: "2026-12" }), "2026-10");
  assert.equal(monthToClose({ lockedThrough: "2026-12", now: "2026-12" }), null);
  assert.match(closeProblem({ ...s, month: "2026-12", now: "2026-12", unmatched: 0 }), /not over yet.*1 January/);
  assert.match(closeProblem({ ...s, month: "2026-12", now: "2027-01", unmatched: 3 }), /3 bank payments are/);
  assert.match(closeProblem({ ...s, month: "2027-01", now: "2027-02", unmatched: 0 }), /one after another/);
  assert.equal(closeProblem({ ...s, month: "2026-12", now: "2027-01", unmatched: 0 }), "");
  assert.deepEqual(closedMonths(s), ["2026-11", "2026-10"]);
});
