import test from "node:test";
import assert from "node:assert/strict";
import {
  validateLines,
  murabahaStart,
  murabahaProfit,
  instalmentPaid,
  assetBought,
  assetDisposed,
  ownerMoney,
  billReceived,
  billPaid,
  moneyMoved,
  pettySpend,
  depreciation,
} from "../lib/core/ledger.js";
import {
  depreciationDueKobo,
  depreciationChargeKobo,
  murabahaSchedule,
  profitDueKobo,
  loanPosition,
  parseCsv,
  parseDate,
  parseAmount,
  detectColumns,
  statementLines,
  lineKey,
  autoMatch,
} from "../lib/core/records.js";

test("every new posting balances", () => {
  const all = [
    murabahaStart({ division: "prints", cost: 5_000_000_00, profit: 750_000_00 }),
    murabahaProfit({ division: "prints", amount: 62_500_00 }),
    instalmentPaid({ division: "prints", amount: 479_166_67, method: "transfer" }),
    assetBought({ division: "group", cost: 350_000_00, funding: "opening" }),
    assetBought({ division: "prints", cost: 90_000_00, funding: "owner" }),
    assetDisposed({ division: "prints", cost: 350_000_00, depreciated: 100_000_00, proceeds: 300_000_00 }),
    assetDisposed({ division: "prints", cost: 350_000_00, depreciated: 100_000_00, proceeds: 0 }),
    ...["in_loan", "in_capital", "out", "dividend", "paid_expense"].map((type) =>
      ownerMoney({ type, amount: 20_000_00, method: "transfer", category: "Rent" })
    ),
    billReceived({ division: "prints", category: "Materials and supplies", amount: 47_000_00 }),
    billPaid({ division: "prints", amount: 47_000_00, method: "transfer" }),
    moneyMoved({ from: "transfer", to: "petty", amount: 10_000_00 }),
    pettySpend({ division: "prints", category: "Transport and delivery", amount: 1_500_00 }),
    depreciation({ division: "group", amount: 9_722_00 }),
  ];
  for (const lines of all) assert.equal(validateLines(lines).ok, true, JSON.stringify(lines));
});

test("an asset sold above its book value books a gain; scrapped, a loss", () => {
  const gain = assetDisposed({ division: "prints", cost: 350_000_00, depreciated: 100_000_00, proceeds: 300_000_00 });
  assert.deepEqual(gain.find((l) => l.account === "4900").credit, 50_000_00);
  const loss = assetDisposed({ division: "prints", cost: 350_000_00, depreciated: 100_000_00, proceeds: 0 });
  assert.deepEqual(loss.find((l) => l.account === "6900").debit, 250_000_00);
});

test("straight-line depreciation starts the month after purchase and stops at cost less residual", () => {
  const laptop = { cost: 350000, residual: 0, lifeYears: 3, boughtOn: "2027-01-10" };
  assert.equal(depreciationDueKobo(laptop, "2027-01"), 0);
  assert.equal(depreciationDueKobo(laptop, "2027-02"), 972_222); // 350,000 / 36 = 9,722.22
  assert.equal(depreciationDueKobo(laptop, "2030-01"), 350_000_00);
  assert.equal(depreciationDueKobo(laptop, "2031-06"), 350_000_00);
  // a missed month is caught up next time
  assert.equal(depreciationChargeKobo({ ...laptop, depreciatedKobo: 972_222 }, "2027-03"), 972_222);
  assert.equal(depreciationChargeKobo({ ...laptop, depreciatedKobo: 972_222 }, "2027-04"), 1_944_444);
  assert.equal(depreciationDueKobo({ ...laptop, lifeYears: 0 }, "2028-01"), 0);
});

test("Murabaha schedule: equal instalments, the profit spread over them, totals exact", () => {
  const s = murabahaSchedule({ cost: 5_000_000, profit: 750_000, count: 12, firstDue: "2027-03-15" });
  assert.equal(s.length, 12);
  assert.equal(s[0].due, "2027-03-15");
  assert.equal(s[11].due, "2028-02-15");
  assert.equal(
    s.reduce((t, x) => t + x.amountKobo, 0),
    5_750_000_00
  );
  assert.equal(
    s.reduce((t, x) => t + x.profitKobo, 0),
    750_000_00
  );
  assert.equal(profitDueKobo(s, "2027-02"), 0);
  assert.equal(profitDueKobo(s, "2027-04"), 125_000_00);
  const pos = loanPosition({ schedule: s, payments: [{ amount: 479166.66 }] }, "2027-05-01");
  assert.equal(pos.next.n, 2);
  assert.equal(pos.late, 1);
});

test("bank statements: CSV, Nigerian dates and amounts are read", () => {
  assert.equal(parseDate("01/12/2026"), "2026-12-01");
  assert.equal(parseDate("2026-12-01 10:22"), "2026-12-01");
  assert.equal(parseDate("05-Jan-2027"), "2027-01-05");
  assert.equal(parseDate("Jan 5, 2027"), "2027-01-05");
  assert.equal(parseAmount("₦1,250.50"), 1250.5);
  assert.equal(parseAmount("(500.00)"), -500);
  assert.equal(parseAmount(""), null);
  const csv = `Account statement\r\nTrans Date,Narration,Debit,Credit,Balance\r\n02/01/2027,"Transfer from Musa, jotters",,"70,000.00","70,000.00"\r\n03/01/2027,POS charge,50.00,,"69,950.00"\r\n`;
  const rows = parseCsv(csv),
    { headerRow, map } = detectColumns(rows);
  assert.equal(headerRow, 1);
  const lines = statementLines(rows, headerRow, map);
  assert.deepEqual(
    lines.map((l) => [l.date, l.amount, l.balance]),
    [
      ["2027-01-02", 70000, 70000],
      ["2027-01-03", -50, 69950],
    ]
  );
  assert.equal(lines[0].description, "Transfer from Musa, jotters");
  assert.equal(lineKey(lines[0]), lineKey({ ...lines[0] }));
  assert.notEqual(lineKey(lines[0]), lineKey(lines[1]));
});

test("reconciliation pairs equal amounts within three days, each entry once", () => {
  const r = autoMatch(
    [
      { id: "s1", date: "2027-01-02", amount: 70000 },
      { id: "s2", date: "2027-01-03", amount: -50 },
      { id: "s3", date: "2027-01-20", amount: 70000 },
    ],
    [
      { id: "j1", date: "2027-01-01", amountKobo: 70000_00 },
      { id: "j2", date: "2027-01-10", amountKobo: -50_00 },
      { id: "j3", date: "2027-01-28", amountKobo: 9_000_00 },
    ]
  );
  assert.deepEqual(r.pairs, [["s1", "j1"]]);
  assert.deepEqual(r.onlyBank, ["s2", "s3"]);
  assert.deepEqual(r.onlyBooks, ["j2", "j3"]);
});

import { REGISTERS, RESERVED_KEYS, mayUseRegister, cleanEntry, contractRepair } from "../lib/core/registers.js";
import { BUILTIN_ROLES, can as canRole, normalizeStaff } from "../lib/core/roles.js";

test("share registers are for directors only; other registers follow their capability", () => {
  const can = (s, cap) => canRole(s, cap, null, BUILTIN_ROLES);
  const ceo = normalizeStaff("u1", { assignments: [{ roleId: "ceo", divisions: [] }] }, "x");
  const accountant = normalizeStaff("u2", { assignments: [{ roleId: "accountant", divisions: [] }] }, "x");
  const director = { ...ceo, director: true };
  for (const k of ["members", "directors", "psc"]) {
    assert.equal(mayUseRegister(ceo, k, can), false);
    assert.equal(mayUseRegister(accountant, k, can), false);
    assert.equal(mayUseRegister(director, k, can), true);
    assert.equal(mayUseRegister({ ...director, active: false }, k, can), false);
  }
  assert.equal(mayUseRegister(accountant, "tax", can), true);
  assert.equal(mayUseRegister(accountant, "minutes", can), false);
  assert.equal(mayUseRegister(ceo, "minutes", can), true);
});

test("register entries are checked against their definition", () => {
  assert.equal(cleanEntry("members", { name: "A" }).ok, false);
  const ok = cleanEntry("members", { name: "Salihu Dahiru Ishaq", shares: "500000", acquiredOn: "2024-09-26" });
  assert.equal(ok.ok, true);
  assert.equal(ok.data.shares, 500000);
  assert.equal(cleanEntry("directors", { name: "X", position: "Chairman", appointedOn: "2024-09-26" }).ok, false);
  assert.equal(cleanEntry("nope", {}).ok, false);
  for (const r of Object.values(REGISTERS)) for (const c of r.columns) assert.ok(r.fields.some((f) => f.key === c));
});

test("no register field can overwrite an entry's register (kind) or bookkeeping", () => {
  for (const [k, r] of Object.entries(REGISTERS))
    for (const f of r.fields) assert.ok(!RESERVED_KEYS.includes(f.key), `${k}.${f.key}`);
  const c = cleanEntry("contracts", { title: "Shop lease", type: "Shop or office lease", party: "Landlord" });
  assert.equal(c.ok, true);
  assert.equal({ kind: "contracts", ...c.data }.kind, "contracts");
  assert.deepEqual(contractRepair({ kind: "Insurance policy", title: "Fire cover" }), {
    kind: "contracts",
    type: "Insurance policy",
  });
  assert.equal(contractRepair({ kind: "contracts", type: "Insurance policy" }), null);
  assert.equal(contractRepair({ kind: "members" }), null);
});

test("the CEO records no company money alone; the accountant keeps every record", () => {
  const ceo = normalizeStaff("u1", { assignments: [{ roleId: "ceo", divisions: [] }] }, "x");
  const acc = normalizeStaff("u2", { assignments: [{ roleId: "accountant", divisions: [] }] }, "x");
  for (const cap of [
    "finance:assets",
    "finance:loans",
    "finance:bills",
    "finance:owners",
    "finance:cash",
    "finance:reconcile",
  ]) {
    assert.equal(canRole(ceo, cap, null, BUILTIN_ROLES), false, cap);
    assert.equal(canRole(acc, cap, null, BUILTIN_ROLES), true, cap);
  }
});
