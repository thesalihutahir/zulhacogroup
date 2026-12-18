import { z } from "zod";
import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { audit } from "@/lib/audit";

const rule = z.object({
  id: z.string().max(40),
  label: z.string().min(2).max(60),
  kind: z.enum(["percent", "fixed"]),
  base: z.enum(["gross", "basic"]).default("gross"),
  value: z.number().min(0).max(1e10),
  side: z.enum(["employee", "employer"]),
  category: z.enum(["tax", "pension", "other"]),
  reducesTax: z.boolean().default(false),
});
const schema = z.object({
  deductions: z.array(rule).max(20),
  taxBands: z
    .array(z.object({ upTo: z.number().min(0).max(1e12).nullable(), rate: z.number().min(0).max(100) }))
    .max(10),
  taxLabel: z.string().max(40).default("Income tax"),
  approvalsRequired: z.number().int().min(1).max(3),
});
export async function POST(req) {
  const g = await staffGuard("payroll:approve");
  if (g.error) return g.error;
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Check the payroll rules.");
  await db()
    .collection("settings")
    .doc("payroll")
    .set({ ...p.data, updatedBy: g.staff.name || g.staff.email, updatedAt: FieldValue.serverTimestamp() });
  await audit(
    g.staff,
    "payroll.config",
    { id: "payroll" },
    { rules: p.data.deductions.length, bands: p.data.taxBands.length, approvals: p.data.approvalsRequired }
  );
  return json({ ok: true });
}
