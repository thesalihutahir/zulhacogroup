import { z } from "zod";
import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { DIVISION_CODES, EXPENSE_CATEGORIES } from "@/lib/constants";
import { audit } from "@/lib/audit";

const schema = z.object({
  division: z.string().refine((d) => d in DIVISION_CODES),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  lines: z.record(z.string(), z.number().min(0).max(1e12)),
});
export async function POST(req) {
  const g = await staffGuard("finance:budgets_manage");
  if (g.error) return g.error;
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Check the budget amounts.");
  const lines = Object.fromEntries(
    Object.entries(p.data.lines).filter(([k, v]) => EXPENSE_CATEGORIES.includes(k) && v > 0)
  );
  await db()
    .collection("budgets")
    .doc(`${p.data.division}-${p.data.month}`)
    .set({
      division: p.data.division,
      month: p.data.month,
      lines,
      updatedBy: g.staff.name || g.staff.email,
      updatedAt: FieldValue.serverTimestamp(),
    });
  await audit(g.staff, "budget.set", { id: `${p.data.division}-${p.data.month}` });
  return json({ ok: true });
}
