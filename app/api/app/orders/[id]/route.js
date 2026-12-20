import { json, bad, staffGuard } from "@/lib/api";
import { db, snap } from "@/lib/firebase-admin";
import { can } from "@/lib/rbac";
import { ORDER_STATUS, ORDER_FLOW } from "@/lib/constants";
import { orderRow } from "@/lib/core/app-shape.js";

export const dynamic = "force-dynamic";

/** One order for the app: money, history and the next steps its division uses. Invoices stay on the web page. */
export async function GET(_req, { params }) {
  const g = await staffGuard("orders:view");
  if (g.error) return g.error;
  const { id } = await params;
  const o = snap(await db().collection("orders").doc(id).get());
  if (!o || !can(g.staff, "orders:view", o.division)) return bad("Not found", 404);
  const flow = [...(ORDER_FLOW[o.division] || ORDER_FLOW.core), "on_hold", "cancelled"];
  return json({
    ...orderRow(o),
    email: o.customer?.email || "",
    requestId: o.requestId || null,
    notes: o.notes || "",
    history: [...(o.history || [])].reverse().map((h) => ({ at: h.at, by: h.by, to: h.to, note: h.note || "" })),
    canEdit: can(g.staff, "orders:edit", o.division),
    statusOptions: [...new Set(flow)]
      .filter((s) => ORDER_STATUS[s])
      .map((value) => ({ value, label: ORDER_STATUS[value] })),
  });
}
