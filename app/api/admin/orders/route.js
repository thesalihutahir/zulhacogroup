import { db, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard, loadRequest } from "@/lib/api";
import { audit } from "@/lib/audit";
import { startOrder } from "@/lib/orders";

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
  const o = await startOrder({ quote: q, request: r, by: g.staff.name || g.staff.email });
  await audit(g.staff, "order.create", { id: o.id, ref: r.ref }, { total: q.total });
  return json({ ok: true, id: o.id });
}
