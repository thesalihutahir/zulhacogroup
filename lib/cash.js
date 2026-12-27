import "server-only";
import { db, FieldValue, snap } from "./firebase-admin";
import { can } from "./rbac";
import { loadBalances } from "./ledger";
import { toMinor, fromMinor } from "./core/ledger.js";
import { fmtWhen, naira } from "./format";
import { notifyCapability } from "./notify";

// The cash box: what the books say is in it, and the counts staff make. A count never changes the books. A difference
// waits for Finance, who finds out why (a payment not written down, change given) and records that in the usual place.

/** The people who handle the box may count it; Finance looks at the differences. */
export const countsCash = (staff) => ["payments:take", "finance:cash"].some((c) => can(staff, c));
export const checksCash = (staff) => can(staff, "finance:cash");

/** What the books say is in the box, in naira. */
export async function cashInBox() {
  const rows = await loadBalances();
  return fromMinor(rows.filter((r) => r.account === "1050").reduce((s, r) => s + (r.debit || 0) - (r.credit || 0), 0));
}
export const openCounts = async () =>
  (await db().collection("cashCounts").where("status", "==", "open").limit(50).get()).docs
    .map(snap)
    .sort((a, b) => b.at - a.at);

const short = (diff) => `${naira(Math.abs(diff))} ${diff < 0 ? "short" : "over"}`;

/** The counting page. null when this person does not handle cash. */
export async function loadCashBox(staff) {
  if (!countsCash(staff)) return null;
  const [books, last] = await Promise.all([
    cashInBox(),
    db().collection("cashCounts").orderBy("at", "desc").limit(10).get(),
  ]);
  const checks = checksCash(staff);
  return {
    books,
    checks,
    counts: last.docs
      .map(snap)
      .filter((c) => checks || c.uid === staff.uid)
      .map((c) => ({
        id: c.id,
        counted: c.counted,
        sub: `${c.by}, ${fmtWhen(c.at)}${c.reason ? `. ${c.reason}` : ""}${c.answer ? `. ${c.sortedBy}: ${c.answer}` : ""}`,
        status: !c.diff ? "Matches" : c.status === "sorted" ? "Sorted" : short(c.diff),
        tone: !c.diff || c.status === "sorted" ? "success" : "warning",
        canSort: checks && c.status === "open" && c.uid !== staff.uid,
      })),
  };
}

export async function saveCount({ staff, counted, reason = "" }) {
  const books = await cashInBox(),
    diff = fromMinor(toMinor(counted) - toMinor(books)),
    by = staff.name || staff.email;
  if (diff && !reason.trim()) throw new Error("Say why it is different, even if you are not sure.");
  const ref = db().collection("cashCounts").doc();
  await ref.set({
    counted,
    books,
    diff,
    reason: reason.trim(),
    uid: staff.uid,
    by,
    at: Date.now(),
    status: diff ? "open" : "sorted",
    createdAt: FieldValue.serverTimestamp(),
  });
  if (diff)
    await notifyCapability(
      "finance:cash",
      null,
      {
        title: `Cash box is ${short(diff)}`,
        body: `Counted by ${by}. ${reason.trim()}`,
        href: "/admin/money/cash",
        type: "money",
      },
      { excludeUid: staff.uid }
    );
  return { id: ref.id, diff, says: diff ? short(diff) : "" };
}

/** Finance has found out why. The count, the difference and the answer all stay on record. */
export async function sortCount({ staff, id, answer }) {
  const ref = db().collection("cashCounts").doc(id);
  await db().runTransaction(async (tx) => {
    const d = await tx.get(ref);
    if (!d.exists) throw new Error("Count not found.");
    if (d.data().status !== "open") throw new Error("This has already been sorted.");
    if (d.data().uid === staff.uid) throw new Error("Someone else must check your own count.");
    tx.update(ref, { status: "sorted", answer, sortedBy: staff.name || staff.email, sortedAt: Date.now() });
  });
}
