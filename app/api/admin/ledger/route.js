import { z } from "zod";
import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { postJournal, reverseJournal } from "@/lib/ledger";
import { toMinor } from "@/lib/core/ledger.js";
import { DIVISION_CODES } from "@/lib/constants";
import { audit } from "@/lib/audit";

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
