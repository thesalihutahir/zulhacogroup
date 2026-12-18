import { z } from "zod";
import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { DIVISION_CODES } from "@/lib/constants";
import { audit } from "@/lib/audit";

const n = z.number().min(0).max(1e12).nullable().optional();
const schema = z.object({
  division: z.string().refine((d) => d in DIVISION_CODES && d !== "group"),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  metrics: z.object({
    requests: n,
    orders: n,
    revenue: n,
    responseMinutes: n,
    quoteAcceptRate: z.number().min(0).max(100).nullable().optional(),
  }),
});

export async function POST(req) {
  const g = await staffGuard("reports:manage_targets");
  if (g.error) return g.error;
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Check the target values.");
  const { division, month, metrics } = p.data;
  await db()
    .collection("targets")
    .doc(`${division}-${month}`)
    .set(
      { division, month, metrics, updatedBy: g.staff.name || g.staff.email, updatedAt: FieldValue.serverTimestamp() },
      { merge: true }
    );
  await audit(g.staff, "targets.set", { id: `${division}-${month}` });
  return json({ ok: true });
}
