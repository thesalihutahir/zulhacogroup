import "server-only";
import { db, snap, FieldValue } from "./firebase-admin";
import { loadBalances } from "./ledger";
import { buildBooks, monthEnd } from "./core/books.js";
import { monthRange } from "./core/finance-overview.js";
import { divisions } from "./content";

export const SCOPES = ["group", ...divisions.map((d) => d.slug)];
const docId = (month, scope) => `${month}_${scope}`;
/** Today's date in Lagos, YYYY-MM-DD. */
export const lagosToday = (now = Date.now()) => new Date(now + 3600000).toISOString().slice(0, 10);

/** The books of a month, or of every month from `from` to it, worked out live from the ledger. */
export async function liveBooks(month, scope = "group", from = month) {
  const [balances, ...js] = await Promise.all([
    loadBalances(),
    ...monthRange(from, month).map((m) => db().collection("journals").where("month", "==", m).limit(5000).get()),
  ]);
  return buildBooks({
    month,
    from,
    division: scope === "group" ? null : scope,
    journals: js.flatMap((s) => s.docs.map(snap)),
    balances,
  });
}
/** The copy frozen at month end, if there is one. */
export async function preparedBooks(month, scope = "group") {
  const d = await db().collection("books").doc(docId(month, scope)).get();
  return d.exists ? snap(d) : null;
}
/** Depreciation and Murabaha profit of a month. Doing it again adds nothing. */
export const postMonthEnd = async (month, by) => (await import("./records")).runMonthEnd(month, by);

/** Work out and freeze the books for every scope of a month. Re-running replaces the copy (for late entries). */
export async function prepareMonth(month, by = "Automatic, month end", { entries = true } = {}) {
  // the month-end entries first, so they are in the books being frozen
  if (entries)
    await postMonthEnd(month, by).catch((e) => console.error("Month-end entries were not posted:", e.message));
  const [js, balances] = await Promise.all([
    db().collection("journals").where("month", "==", month).limit(5000).get(),
    loadBalances(),
  ]);
  const journals = js.docs.map(snap);
  const out = [];
  for (const scope of SCOPES) {
    const pack = buildBooks({ month, division: scope === "group" ? null : scope, journals, balances });
    // A Firestore document holds about 1 MB: very busy months keep the summaries and rebuild the detail live.
    const full = JSON.stringify(pack).length < 800_000;
    await db()
      .collection("books")
      .doc(docId(month, scope))
      .set({
        month,
        scope,
        pack: full ? pack : { ...pack, general: [], cash: pack.cash.map((c) => ({ ...c, entries: [] })) },
        detailKept: full,
        balanced: pack.balanced,
        preparedBy: by,
        preparedAt: FieldValue.serverTimestamp(),
        preparedMs: Date.now(),
      });
    out.push({ scope, balanced: pack.balanced, journals: pack.counts.journals });
  }
  return out;
}
export const isMonthEnd = (today) => monthEnd(today.slice(0, 7)) === today;
