import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { collectCustomerData, eraseCustomer } from "@/lib/privacy";
import { audit } from "@/lib/audit";

export const maxDuration = 60;
const email = (v) =>
  String(v || "")
    .trim()
    .toLowerCase();
export async function POST(req) {
  const g = await staffGuard("customers:privacy");
  if (g.error) return g.error;
  const me = g.staff,
    b = await readJson(req),
    e = email(b?.email);
  if (b?.action === "export") {
    if (!/^\S+@\S+\.\S+$/.test(e)) return bad("Enter a valid email address.");
    const data = await collectCustomerData(e);
    await audit(me, "privacy.export", { id: e });
    return json({ data });
  }
  if (b?.action === "erase") {
    if (!/^\S+@\S+\.\S+$/.test(e) || email(b.confirm) !== e) return bad("Type the customer's email again to confirm.");
    const n = await eraseCustomer(e);
    if (b.requestId)
      await db()
        .collection("privacyRequests")
        .doc(String(b.requestId))
        .update({ status: "done", doneBy: me.name || me.email, doneAt: FieldValue.serverTimestamp(), result: n })
        .catch(() => {});
    await audit(me, "privacy.erase", { id: e }, n);
    return json({
      ok: true,
      result: n,
      message: `Done. ${n.requests} request(s), ${n.orders} order(s), ${n.donations} donation(s) and ${n.applications} application(s) were erased or anonymised.`,
    });
  }
  if (b?.action === "dismiss") {
    await db()
      .collection("privacyRequests")
      .doc(String(b.requestId || ""))
      .update({
        status: "dismissed",
        doneBy: me.name || me.email,
        doneAt: FieldValue.serverTimestamp(),
        note: String(b.note || "").slice(0, 300),
      });
    await audit(me, "privacy.dismiss", { id: b.requestId });
    return json({ ok: true });
  }
  return bad("Unknown action");
}
