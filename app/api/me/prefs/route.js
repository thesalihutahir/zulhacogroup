import { db } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";

/** Saves the order of a Home section (menu or figures) for the signed-in staff member. */
export async function POST(req) {
  const g = await staffGuard();
  if (g.error) return g.error;
  const b = await readJson(req);
  const key = String(b?.key || "");
  if (!/^[a-z][a-z0-9:_-]{0,40}$/.test(key)) return bad("Unknown section");
  if (!Array.isArray(b.order) || b.order.length > 80 || b.order.some((x) => typeof x !== "string" || x.length > 100))
    return bad("Invalid order");
  await db()
    .collection("staff")
    .doc(g.staff.uid)
    .set({ homeLayout: { [key.replace(/[:]/g, "_")]: b.order } }, { merge: true });
  return json({ ok: true });
}
