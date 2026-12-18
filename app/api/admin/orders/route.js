import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard, loadRequest } from "@/lib/api";
import { audit } from "@/lib/audit";

// Create an order from an accepted quote.
export async function POST(req) {
  const b = await readJson(req);
  const qd = await db()
    .collection("quotes")
    .doc(String(b?.quoteId || ""))
    .get();
  if (!qd.exists) return bad("Quote not found", 404);
  const q = snap(qd);
  const r = await loadRequest(q.requestId);
  const g = await staffGuard("orders:edit", r.division);
  if (g.error) return g.error;
  if (q.status !== "accepted") return bad("The quote must be accepted first.");
  const exist = await db().collection("orders").where("requestId", "==", r.id).limit(1).get();
  if (!exist.empty) return json({ ok: true, id: exist.docs[0].id });
  const now = Date.now();
  const o = db().collection("orders").doc();
  await o.set({
    requestId: r.id,
    ref: r.ref,
    division: r.division,
    divisionLabel: r.divisionLabel,
    quoteId: q.id,
    customerEmail: r.customerEmail,
    customer: r.contact,
    total: q.total,
    paid: 0,
    status: "confirmed",
    delivery: { method: r.delivery || "delivery", address: r.city || "" },
    assignedTo: r.assignedTo || null,
    assignedName: r.assignedName || null,
    dueDate: r.deadline || null,
    createdAt: FieldValue.serverTimestamp(),
    history: [
      { at: now, by: g.staff.name || g.staff.email, to: "confirmed", note: "Order created from accepted quote" },
    ],
  });
  await db()
    .collection("requests")
    .doc(r.id)
    .update({
      status: "converted",
      history: FieldValue.arrayUnion({
        at: now,
        by: g.staff.name || g.staff.email,
        to: "converted",
        note: "Converted to order",
      }),
    });
  await audit(g.staff, "order.create", { id: o.id, ref: r.ref }, { total: q.total });
  return json({ ok: true, id: o.id });
}
