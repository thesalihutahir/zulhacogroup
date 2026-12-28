import "server-only";
import { db, FieldValue, snap } from "./firebase-admin";
import { validateLines, reverseLines } from "./core/ledger.js";

export const monthOf = (ms) => new Date(ms + 3600000).toISOString().slice(0, 7);

/** Refuses dates in a closed period. Reads the closing date straight from the database (never from a cache or a
 *  default): if it cannot be read, nothing is posted. Give the transaction that posts an entry with a chosen date:
 *  then a month cannot be closed between this check and the entry landing. */
export async function assertPeriodOpen(date = Date.now(), tx = null) {
  const month = monthOf(date),
    ref = db().collection("settings").doc("main"),
    sd = await (tx ? tx.get(ref) : ref.get()),
    locked = sd.exists ? sd.data().ledgerLockedThrough || "" : "";
  if (locked && month <= locked)
    throw new Error(`The books are closed through ${locked}. Ask the CFO to reopen the period.`);
}

/** The writes for one balanced journal and its running balances, for use inside a batch or transaction.
 *  Returns [{ ref, data, mode }] where mode is "create" (the journal) or "merge" (balance rows). */
export function journalWrites({ id, date = Date.now(), memo, source, lines, by }) {
  const v = validateLines(lines, { allowRetired: source?.type === "reversal" });
  if (!v.ok) throw new Error(v.reason);
  const month = monthOf(date),
    ref = id ? db().collection("journals").doc(id) : db().collection("journals").doc();
  const out = [
    {
      ref,
      mode: "create",
      data: {
        date,
        month,
        memo: String(memo || "").slice(0, 300),
        source: source || null,
        lines,
        total: v.total,
        by: by || null,
        createdAt: FieldValue.serverTimestamp(),
        reversed: false,
      },
    },
  ];
  // one write per balance row, even when several journal lines hit the same account and division
  const agg = {};
  for (const l of lines) {
    const div = l.division || "group",
      key = `${l.account}_${div}_${month}`,
      e = agg[key] || (agg[key] = { account: l.account, division: div, month, debit: 0, credit: 0 });
    e.debit += l.debit;
    e.credit += l.credit;
  }
  for (const [key, e] of Object.entries(agg))
    out.push({
      ref: db().collection("ledgerBalances").doc(key),
      mode: "merge",
      data: {
        account: e.account,
        division: e.division,
        month,
        debit: FieldValue.increment(e.debit),
        credit: FieldValue.increment(e.credit),
      },
    });
  return out;
}
/** Adds journal writes to a transaction or batch (anything with create/set). */
export function addJournal(txOrBatch, journal) {
  const ws = journalWrites(journal);
  for (const w of ws)
    w.mode === "create" ? txOrBatch.create(w.ref, w.data) : txOrBatch.set(w.ref, w.data, { merge: true });
  return ws[0].ref.id;
}

/** Post one balanced journal and update the running balances in the same atomic commit.
 *  With a fixed `id`, posting the same event twice is harmless: the second attempt is ignored. */
export async function postJournal(journal) {
  try {
    return await db().runTransaction(async (tx) => {
      await assertPeriodOpen(journal.date ?? Date.now(), tx);
      return addJournal(tx, journal);
    });
  } catch (e) {
    if (journal.id && /already exists|ALREADY_EXISTS/i.test(e.message || "")) return journal.id;
    throw e;
  }
}
/** Undo a journal by posting its mirror image. The original is kept and marked as reversed. */
export async function reverseJournal(id, by, reason) {
  const d = await db().collection("journals").doc(id).get();
  if (!d.exists) throw new Error("Journal not found.");
  const j = snap(d);
  if (j.reversed) throw new Error("This journal has already been reversed.");
  if (String(id).startsWith("reverse-")) throw new Error("A reversal cannot be reversed. Post a new journal instead.");
  const rid = await postJournal({
    id: `reverse-${id}`,
    memo: `Reversal of ${j.memo || id}${reason ? `: ${reason}` : ""}`,
    source: { type: "reversal", id },
    lines: reverseLines(j.lines),
    by,
  });
  await d.ref.update({ reversed: true, reversedBy: by || null, reversedAt: FieldValue.serverTimestamp() });
  return rid;
}
/** All running-balance rows (one per account, division and month: roughly 1,200 a year at full use). */
const BALANCE_LIMIT = 20000;
export async function loadBalances() {
  const s = await db().collection("ledgerBalances").limit(BALANCE_LIMIT).get();
  if (s.size >= BALANCE_LIMIT)
    console.error(
      `ledgerBalances reached ${BALANCE_LIMIT} rows: reports would be incomplete. Add yearly closing balances.`
    );
  return s.docs.map((d) => d.data());
}
