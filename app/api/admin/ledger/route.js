import { z } from "zod";
import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { postJournal, reverseJournal } from "@/lib/ledger";
import { toMinor } from "@/lib/core/ledger.js";
import { DIVISION_CODES } from "@/lib/constants";
import { audit } from "@/lib/audit";
import { prepareMonth, postMonthEnd, lagosToday } from "@/lib/books";
import { unmatchedIn } from "@/lib/bank";
import { periodState } from "@/lib/money-reports";
import { closeProblem, monthName } from "@/lib/core/month-end.js";

const line = z.object({
  account: z.string().min(4).max(4),
  debit: z.number().min(0).max(1e12).default(0),
  credit: z.number().min(0).max(1e12).default(0),
  division: z
    .string()
    .refine((d) => d in DIVISION_CODES)
    .optional()
    .nullable(),
});
const manual = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  memo: z.string().min(3).max(300),
  lines: z.array(line).min(2).max(30),
});

export async function POST(req) {
  const b = await readJson(req);
  if (b?.action === "manual") {
    const g = await staffGuard("finance:journals_post");
    if (g.error) return g.error;
    const p = manual.safeParse(b);
    if (!p.success) return bad("Check the journal details.");
    try {
      const id = await postJournal({
        date: Date.parse(`${p.data.date}T12:00:00+01:00`),
        memo: p.data.memo,
        source: { type: "manual" },
        lines: p.data.lines.map((l) => ({
          account: l.account,
          debit: toMinor(l.debit),
          credit: toMinor(l.credit),
          division: l.division || null,
        })),
        by: g.staff.name || g.staff.email,
      });
      await audit(g.staff, "journal.manual", { id });
      return json({ ok: true, id });
    } catch (e) {
      return bad(e.message);
    }
  }
  if (b?.action === "reverse") {
    const g = await staffGuard("finance:journals_post");
    if (g.error) return g.error;
    try {
      const id = await reverseJournal(
        String(b.id || ""),
        g.staff.name || g.staff.email,
        String(b.reason || "").slice(0, 200)
      );
      await audit(g.staff, "journal.reverse", { id: b.id });
      return json({ ok: true, id });
    } catch (e) {
      return bad(e.message);
    }
  }
  if (b?.action === "close") {
    const g = await staffGuard("finance:periods_close");
    if (g.error) return g.error;
    const month = String(b.month || ""),
      who = g.staff.name || g.staff.email,
      { lockedThrough, firstMonth } = await periodState(),
      now = lagosToday().slice(0, 7);
    const why = closeProblem({ month, lockedThrough, firstMonth, now, unmatched: await unmatchedIn(month) });
    if (why) return bad(why, 409);
    try {
      await postMonthEnd(month, who);
    } catch (e) {
      console.error("close month", month, e.message);
      return bad("The month's last entries could not be written, so the month is still open. Try again.", 409);
    }
    // Closed first and copied after, so nothing can slip in between. Entries with a chosen date
    // check the lock in the same transaction that posts them; the wait is for those dated "now" at midnight.
    const lock = (through) =>
      db()
        .collection("settings")
        .doc("main")
        .set({ ledgerLockedThrough: through, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    await lock(month);
    try {
      await new Promise((r) => setTimeout(r, 3000));
      const made = await prepareMonth(month, who, { entries: false });
      if (!made.every((x) => x.balanced)) throw new Error("unbalanced");
    } catch (e) {
      await lock(lockedThrough);
      if (e.message === "unbalanced")
        return bad("The two sides of the books do not agree. Ask the accountant to look first.", 409);
      console.error("close month", month, e.message);
      return bad("The month could not be closed, so it is still open. Try again.", 409);
    }
    await audit(g.staff, "ledger.lock", { id: "main" }, { through: month });
    return json({ ok: true, message: `${monthName(month)} is closed.` });
  }
  if (b?.action === "lock") {
    const g = await staffGuard("finance:periods_close");
    if (g.error) return g.error;
    const month = String(b.month || "");
    if (month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return bad("Choose a valid month.");
    await db()
      .collection("settings")
      .doc("main")
      .set({ ledgerLockedThrough: month, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    await audit(g.staff, "ledger.lock", { id: "main" }, { through: month || "open" });
    return json({ ok: true });
  }
  return bad("Unknown action");
}
