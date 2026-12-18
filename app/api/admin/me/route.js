import { z } from "zod";
import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";

const schema = z.object({
  phone: z.string().max(30).default(""),
  emergencyName: z.string().max(120).default(""),
  emergencyPhone: z.string().max(30).default(""),
});
// Staff can keep their own contact and emergency details up to date.
export async function POST(req) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Check your details.");
  await db()
    .collection("hr_profiles")
    .doc(g.staff.uid)
    .set({ ...p.data, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  return json({ ok: true });
}
