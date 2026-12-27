import "server-only";
import { db, FieldValue, snap } from "./firebase-admin";
import { postJournal } from "./ledger";
import { notifyCapability } from "./notify";

// Money that moved but could not be written to the books (or that a person must look at). Nothing about money may
// fail in silence: each one is kept in `moneyIssues` until it is posted or a person explains it.

const HREF = "/admin/finance/payments";

/** Keep one problem, once per id, and tell the people who look after payments. `journal` is posted again on retry. */
export async function flagIssue({ id, title, detail = "", division = null, journal = null }) {
  const ref = db().collection("moneyIssues").doc(String(id));
  try {
    await ref.create({
      title,
      detail: String(detail).slice(0, 300),
      division,
      journal,
      status: "open",
      createdMs: Date.now(),
      createdAt: FieldValue.serverTimestamp(),
    });
  } catch (e) {
    if (/already exists|ALREADY_EXISTS/i.test(e.message || "")) return;
    throw e;
  }
  await notifyCapability("payments:record", division === "group" ? null : division, {
    title,
    body: String(detail).slice(0, 200),
    href: HREF,
    type: "alert",
  });
}

/** Post a journal; if the books refuse it (a closed month, a database error), keep it as an open problem instead. */
export async function postOrFlag(journal, { title, division = null }) {
  // The date is fixed now, so a later retry records the day the money really moved.
  const j = { ...journal, date: journal.date ?? Date.now() };
  try {
    await postJournal(j);
    return true;
  } catch (e) {
    console.error("journal not posted", j.id, e.message);
    await flagIssue({ id: j.id, title, detail: e.message, division, journal: j });
    return false;
  }
}

export async function openIssues() {
  const s = await db().collection("moneyIssues").where("status", "==", "open").limit(100).get();
  return s.docs.map(snap).sort((a, b) => (b.createdMs || 0) - (a.createdMs || 0));
}

/** Try the missing entry again. Safe to repeat: the journal's id allows it to be posted once only. */
export async function retryIssue(id, by) {
  const ref = db().collection("moneyIssues").doc(String(id)),
    d = await ref.get();
  if (!d.exists || d.data().status !== "open") throw new Error("This has already been dealt with.");
  const j = d.data().journal;
  if (!j) throw new Error("There is no entry to post. Look into it, then write what you did.");
  await postJournal(j);
  if (j.source?.type === "reversal")
    await db()
      .collection("journals")
      .doc(j.source.id)
      .update({ reversed: true, reversedBy: by || null, reversedAt: FieldValue.serverTimestamp() })
      .catch(() => {});
  await ref.update({ status: "posted", resolvedBy: by || null, resolvedAt: FieldValue.serverTimestamp() });
}

export async function closeIssue(id, by, note) {
  const ref = db().collection("moneyIssues").doc(String(id)),
    d = await ref.get();
  if (!d.exists || d.data().status !== "open") return false;
  await ref.update({
    status: "closed",
    note: String(note || "").slice(0, 300),
    resolvedBy: by || null,
    resolvedAt: FieldValue.serverTimestamp(),
  });
  return true;
}
