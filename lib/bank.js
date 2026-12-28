import "server-only";
import { db } from "./firebase-admin";
import { bankMonth } from "./records";
import { can } from "./rbac";
import { getSettings } from "./settings";
import { moduleOn } from "./modules";
import { lastMonths, monthLabel } from "./kpis";
import { matchView, surePairs } from "./core/bank-match.js";
import { shiftMonth } from "./core/finance-overview.js";
import { EXPENSE_ACCOUNT } from "./core/ledger.js";
import { EXPENSE_CATEGORIES } from "./constants";
import { spendLabel, spendDivision } from "./core/spend.js";

export const BANK_NAME = { 1000: "Moniepoint", 1010: "Jaiz Bank" };
export const bankOf = (a) => (a === "1010" ? "1010" : "1000");
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Several months of the statement and of our books together, so a payment near a month's end still finds its pair. */
async function load(months, account) {
  const all = await Promise.all([...new Set(months)].sort().map((m) => bankMonth(m, account)));
  return { statement: all.flatMap((x) => x.statement), ledger: all.flatMap((x) => x.ledger) };
}
const freeOf = ({ statement, ledger }) => {
  const used = new Set(statement.map((s) => s.matched).filter(Boolean));
  return { lines: statement.filter((s) => !s.matched), entries: ledger.filter((e) => !used.has(e.id)) };
};

/** Pairs what nobody needs to look at in these months. Returns how many. */
export async function matchSure(months, account) {
  const wide = months.flatMap((m) => [shiftMonth(m, -1), m, shiftMonth(m, 1)]),
    { lines, entries } = freeOf(await load(wide, account)),
    pairs = surePairs(lines, entries);
  for (const [line, entry] of pairs)
    await db().collection("bankLines").doc(line).update({ matched: entry, matchedBy: "auto" });
  return pairs.length;
}

/** Keeps the "matched with the bank" record of a month true: written when its last line is matched, removed otherwise. */
export async function noteMatched(month, account, by) {
  const ref = db().collection("bankRecs").doc(`${account}_${month}`),
    { statement, ledger } = await bankMonth(month, account);
  const left = statement.filter((s) => !s.matched).length,
    used = new Set(statement.map((s) => s.matched));
  if (!statement.length || left) {
    if ((await ref.get()).exists) await ref.delete();
    return left;
  }
  await ref.set({
    month,
    account,
    statementLines: statement.length,
    unmatchedBank: 0,
    unmatchedBooks: ledger.filter((l) => !used.has(l.id)).length,
    statementClosing: statement.findLast((s) => s.balance != null)?.balance ?? null,
    by,
    at: Date.now(),
  });
  return 0;
}

/** Joins a statement line to an entry in our books. Refuses a different amount, or an entry another line already has. */
export async function joinLine(lineId, entryId, by) {
  const ref = db()
      .collection("bankLines")
      .doc(String(lineId || "-")),
    jref = db()
      .collection("journals")
      .doc(String(entryId || "-"));
  return db().runTransaction(async (tx) => {
    const [l, j] = [await tx.get(ref), await tx.get(jref)];
    if (!l.exists || !j.exists) throw new Error("That payment is not there any more. Refresh the page.");
    const line = l.data(),
      account = bankOf(line.account),
      kobo = (j.data().lines || [])
        .filter((x) => x.account === account)
        .reduce((t, x) => t + (x.debit || 0) - (x.credit || 0), 0);
    if (line.matched) throw new Error("This line is already matched.");
    if (kobo !== Math.round(line.amount * 100)) throw new Error("The two amounts are not the same.");
    const taken = await db().collection("bankLines").where("matched", "==", entryId).limit(1).get();
    if (!taken.empty) throw new Error("Another line on the statement already has that payment.");
    tx.update(ref, { matched: entryId, matchedBy: by });
    return { month: line.month, account };
  });
}

// What a bank line nobody recorded can be: plain words, each with its account in the books.
const IN = [
  { value: "4900", label: "Other income" },
  { value: "2500", label: "An owner put money in" },
  { value: "1020", label: "A payout from Paystack" },
  { value: "1050", label: "Cash taken to the bank" },
];
const OUT = [
  ...EXPENSE_CATEGORIES.filter((c) => c !== "Equipment").map((c) => ({
    value: EXPENSE_ACCOUNT[c],
    label: spendLabel(c),
    division: spendDivision(c),
  })),
  { value: "1050", label: "Cash taken out for the cash box" },
  { value: "2500", label: "An owner took money out" },
];

/** Match with the bank, for the website and the app. q: { bank, month } (month: an older one). null: may not. */
export async function loadMatch(staff, q = {}) {
  if (!can(staff, "finance:reconcile") || !moduleOn(await getSettings(), "finance")) return null;
  const account = bankOf(q.bank),
    other = account === "1000" ? "1010" : "1000",
    recent = lastMonths(2),
    months = MONTH.test(q.month || "") && !recent.includes(q.month) ? [shiftMonth(q.month, -1), q.month] : recent;
  const all = await load(months, account),
    v = matchView(all.statement, all.ledger);
  return {
    account,
    name: BANK_NAME[account],
    other: { id: other, name: BANK_NAME[other] },
    period: months === recent ? "" : monthLabel(q.month),
    empty: !all.statement.length,
    ...v,
    kinds: { in: IN, out: OUT },
  };
}

/** How many statement lines of a month are still to match, both banks together. */
export async function unmatchedIn(month) {
  const s = await db().collection("bankLines").where("month", "==", month).get();
  return s.docs.filter((d) => !d.data().matched).length;
}
