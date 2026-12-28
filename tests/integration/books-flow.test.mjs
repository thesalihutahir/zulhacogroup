// The books from day to day: spending, the bank statement, and closing the month.
import "./boot.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { installFakeGoogle } from "./fake-firestore.mjs";

installFakeGoogle();
const { db } = await import("../../lib/firebase-admin.js");
const { signSession } = await import("../../lib/jwt.js");
const { normalizeStaff } = await import("../../lib/core/roles.js");
const { postJournal, loadBalances } = await import("../../lib/ledger.js");
const { shiftMonth } = await import("../../lib/core/finance-overview.js");
const { currentMonth } = await import("../../lib/core/metrics.js");
const { loadExpenses } = await import("../../lib/finance-desks.js");
const { loadIncome } = await import("../../lib/income-page.js");
const { loadMatch } = await import("../../lib/bank.js");
const { loadReports } = await import("../../lib/money-reports.js");
const expenses = await import("../../app/api/admin/expenses/route.js");
const records = await import("../../app/api/admin/records/route.js");
const ledger = await import("../../app/api/admin/ledger/route.js");
const books = await import("../../app/api/admin/books/route.js");

const person = async (uid, roles, director) => {
  const s = {
    email: `${uid}@x.com`,
    name: uid,
    active: true,
    director,
    assignments: roles.map((roleId) => ({ roleId, divisions: [] })),
    createdMs: 1,
  };
  await db().collection("staff").doc(uid).set(s);
  return normalizeStaff(uid, s, null);
};
const cfo = await person("salihu", ["cfo", "coo"], true),
  ceo = await person("abdul", ["ceo", "cmo"], true);
await person("hauwa", ["accountant"], false);
const as = async (uid, body, api = expenses) => {
  globalThis.__cookie = await signSession({ uid, email: `${uid}@x.com`, staff: true, mfa: "ok" }, 3600);
  const r = await api.POST(new Request("http://x/api", { method: "POST", body: JSON.stringify(body) }), {});
  return { status: r.status, ...(await r.json()) };
};
const balance = async (account) =>
  (await loadBalances()).filter((r) => r.account === account).reduce((s, r) => s + (r.debit || 0) - (r.credit || 0), 0);
const spend = (uid, x) =>
  as(uid, {
    action: "submit",
    expense: { amount: 38000, description: "Diesel for the generator", category: "Utilities", paidFrom: "cash", ...x },
  });

test("a director's small spending goes straight into the books, from the cash box", async () => {
  const r = await spend("salihu");
  assert.equal(r.paid, true, r.error);
  assert.equal(await balance("1050"), -3800000);
  assert.equal(await balance("6110"), 3800000);
  const row = (await loadExpenses(cfo)).rows[0];
  assert.deepEqual([row.status, row.lines[1]], ["Paid", ["Paid from", "Cash box"]]);
});

test("above the limit, or by staff, it waits; the yes is what puts it in the books", async () => {
  const big = await spend("salihu", { amount: 60000, category: "Rent", paidFrom: "transfer" });
  assert.equal(big.paid, undefined);
  assert.equal(await balance("1000"), 0);
  assert.equal((await as("salihu", { action: "approve", id: big.id })).status, 403, "not your own");
  const staff = await spend("hauwa", { amount: 500, category: "Outsourced printing" });
  assert.equal(staff.paid, undefined);
  assert.equal((await db().collection("expenses").doc(staff.id).get()).data().division, "prints");
  assert.equal((await as("abdul", { action: "approve", id: staff.id })).status, 200);
  assert.equal(await balance("1050"), -3850000);
  assert.equal((await as("abdul", { action: "approve", id: staff.id })).status, 400, "only once");
  assert.equal(await balance("1050"), -3850000);
});

test("Jaiz needs both directors whatever the amount", async () => {
  const j = await spend("hauwa", { amount: 900, category: "Rent", paidFrom: "jaiz" });
  assert.equal((await as("abdul", { action: "approve", id: j.id })).waiting, true);
  assert.equal(await balance("1010"), 0);
  assert.equal((await as("salihu", { action: "approve", id: j.id })).status, 200);
  assert.equal(await balance("1010"), -90000);
});

test("asked first, approved, then marked as paid", async () => {
  const r = await spend("hauwa", { amount: 7000, paidFrom: "" });
  await as("abdul", { action: "approve", id: r.id });
  const row = (await loadExpenses(cfo)).rows.find((x) => x.id === r.id);
  assert.deepEqual([row.status, row.canPay], ["To pay", true]);
  assert.equal((await as("salihu", { action: "paid", id: r.id, method: "transfer" })).status, 200);
  assert.equal(await balance("1000"), -700000);
  const inc = await loadIncome(cfo);
  assert.deepEqual([inc.came, inc.went, inc.left], [0, 46400, -46400]);
});

const now = currentMonth(),
  last = shiftMonth(now, -1),
  noon = (d) => Date.parse(`${d}T12:00:00+01:00`);
const took = (id, day, naira, name, by = "Ada") =>
  postJournal({
    id,
    date: noon(`${last}-${day}`),
    memo: `Payment from ${name}`,
    source: { type: "payment", id, name },
    lines: [
      { account: "1000", debit: naira * 100, credit: 0, division: "prints" },
      { account: "1100", debit: 0, credit: naira * 100, division: "prints" },
    ],
    by,
  });
const upload = (lines) =>
  as(
    "hauwa",
    {
      action: "bank.import",
      statement: {
        bank: "Moniepoint",
        account: "1000",
        lines: lines.map(([d, amount, description]) => ({ date: `${last}-${d}`, amount, description })),
      },
    },
    records
  );

test("a statement: sure pairs are matched, the rest wait for a person", async () => {
  await took("p1", "05", 45000, "Amina Bello");
  await took("p2", "10", 30000, "Kano Traders");
  await took("p3", "11", 30000, "Musa Ali");
  const r = await upload([
    ["05", 45000, "TRF AMINA BELLO"],
    ["12", 30000, "NIP 00331"],
    ["15", -53, "SMS CHARGE"],
  ]);
  assert.match(r.message, /^3 payments added, 1 matched already/, r.error);
  assert.match((await upload([["05", 45000, "TRF AMINA BELLO"]])).message, /already/);
  const v = await loadMatch(cfo);
  assert.deepEqual([v.left.length, v.matched.n, v.left[0].match.name], [2, 1, "Musa Ali"]);
  assert.match(v.left[0].match.sub, /^Taken by Ada, 11 /);
});

test("not this one, then the right one; never one entry twice or a different amount", async () => {
  const [l] = (await loadMatch(cfo)).left;
  await as("hauwa", { action: "bank.not", lineId: l.id, journalId: "p3" }, records);
  assert.equal((await loadMatch(cfo)).left[0].match.id, "p2");
  assert.match(
    (await as("hauwa", { action: "bank.link", lineId: l.id, journalId: "p1" }, records)).error,
    /not the same/
  );
  assert.equal((await as("hauwa", { action: "bank.link", lineId: l.id, journalId: "p2" }, records)).status, 200);
  await upload([["13", 30000, "NIP 00442"]]);
  const again = (await loadMatch(cfo)).left.find((x) => x.in);
  assert.match(
    (await as("hauwa", { action: "bank.link", lineId: again.id, journalId: "p2" }, records)).error,
    /already has that/
  );
  await as("hauwa", { action: "bank.link", lineId: again.id, journalId: "p3" }, records);
});

test("an entry that is being posted while the month is locked does not land in it", async () => {
  const main = db().collection("settings").doc("main");
  globalThis.__beforeTxRead = async (path) => {
    if (path !== "settings/main") return;
    globalThis.__beforeTxRead = null;
    await main.set({ ledgerLockedThrough: last }, { merge: true }); // the check has read "open"; the lock lands now
  };
  try {
    await assert.rejects(took("race", "21", 10, "Race"), /closed/);
    assert.equal((await db().collection("journals").doc("race").get()).exists, false);
  } finally {
    globalThis.__beforeTxRead = null;
    await main.set({ ledgerLockedThrough: "" }, { merge: true });
  }
});

test("a month closes only when over and matched, and then takes nothing more", async () => {
  const close = (month) => as("salihu", { action: "close", month }, ledger);
  assert.match((await close(last)).error, /1 bank payment is still to match/);
  assert.equal((await loadReports(cfo)).close.sub, "1 bank payment left to match");
  const [fee] = (await loadMatch(cfo)).left;
  assert.equal(fee.charge, true);
  const rec = await as(
    "hauwa",
    { action: "bank.post", lineId: fee.id, account: "6160", division: "group", memo: "SMS charge" },
    records
  );
  assert.equal(rec.status, 200, rec.error);
  assert.ok((await db().collection("bankRecs").doc(`1000_${last}`).get()).exists, "the month is noted as matched");
  assert.equal((await as("hauwa", { action: "close", month: last }, ledger)).status, 403);
  assert.equal((await close(last)).status, 200);
  await assert.rejects(took("late", "20", 10, "Late"), /closed|locked/i);
  assert.match((await close(now)).error, /not over yet/);
  const v = await loadReports(ceo);
  assert.deepEqual([v.closed.length, v.closed[0].month], [1, last]);
});

test("a report over several months downloads", async () => {
  globalThis.__cookie = await signSession({ uid: "salihu", email: "salihu@x.com", staff: true, mfa: "ok" }, 3600);
  const get = async (q) => {
    const r = await books.GET(new Request(`http://x/api/admin/books?${new URLSearchParams(q)}`));
    return { status: r.status, text: await r.text() };
  };
  const r = await get({ from: last, month: now, book: "profit" });
  assert.equal(r.status, 200, r.text);
  assert.match(r.text, new RegExp(`${last} to ${now}`));
  assert.match((await get({ from: last, month: now, book: "cash" })).text, /Amina Bello/);
  assert.equal((await get({ from: now, month: last, book: "cash" })).status, 400);
});
