import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { audit } from "@/lib/audit";
import { refreshPublicSite } from "@/lib/site-cache";

export async function POST(req) {
  const b = await readJson(req);
  const d = await db()
    .collection("testimonials")
    .doc(String(b?.id || ""))
    .get();
  if (!d.exists) return bad("Not found", 404);
  const g = await staffGuard("marketing:testimonials", d.data().division);
  if (g.error) return g.error;
  if (b.action === "delete") await d.ref.delete();
  else if (b.action === "approve" || b.action === "reject")
    await d.ref.update({
      status: b.action === "approve" ? "approved" : "rejected",
      reviewedBy: g.staff.name || g.staff.email,
      reviewedAt: FieldValue.serverTimestamp(),
    });
  else return bad("Unknown action");
  refreshPublicSite();
  await audit(g.staff, `testimonial.${b.action}`, { id: d.id });
  return json({ ok: true });
}
