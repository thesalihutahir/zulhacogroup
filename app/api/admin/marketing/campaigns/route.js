import { z } from "zod";
import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { DIVISION_CODES } from "@/lib/constants";
import { audit } from "@/lib/audit";

const schema = z.object({
  name: z.string().min(2).max(100),
  code: z.string().regex(/^[a-z0-9-]{2,30}$/, "Use 2-30 lowercase letters, numbers or dashes"),
  division: z.string().refine((d) => d in DIVISION_CODES),
  channel: z.string().max(40),
  startsAt: z.string().max(10).optional().nullable(),
  endsAt: z.string().max(10).optional().nullable(),
  notes: z.string().max(1000).optional().default(""),
  active: z.boolean().default(true),
  isNew: z.boolean().optional(),
});
export async function POST(req) {
  const b = await readJson(req);
  if (b?.action === "delete") {
    const d = await db()
      .collection("campaigns")
      .doc(String(b.code || ""))
      .get();
    if (!d.exists) return bad("Not found", 404);
    const g = await staffGuard("marketing:campaigns", d.data().division);
    if (g.error) return g.error;
    await d.ref.delete();
    await audit(g.staff, "campaign.delete", { id: d.id });
    return json({ ok: true });
  }
  const p = schema.safeParse(b);
  if (!p.success) return bad(p.error.issues[0]?.message || "Check the campaign details.");
  const c = p.data,
    g = await staffGuard("marketing:campaigns", c.division);
  if (g.error) return g.error;
  const ref = db().collection("campaigns").doc(c.code),
    ex = await ref.get();
  if (c.isNew && ex.exists) return bad("That campaign code is already in use.");
  const { isNew, ...data } = c;
  await ref.set(
    {
      ...data,
      updatedAt: FieldValue.serverTimestamp(),
      ...(ex.exists ? {} : { createdAt: FieldValue.serverTimestamp(), createdBy: g.staff.uid }),
    },
    { merge: true }
  );
  await audit(g.staff, ex.exists ? "campaign.update" : "campaign.create", { id: c.code });
  return json({ ok: true });
}
