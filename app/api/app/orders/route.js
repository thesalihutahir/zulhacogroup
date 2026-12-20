import { json, staffGuard } from "@/lib/api";
import { listOrders } from "@/lib/queries";
import { orderRow } from "@/lib/core/app-shape.js";

export const dynamic = "force-dynamic";

/** Orders this person may see, newest first. ?status=ready filters; ?active=1 hides completed and cancelled. */
export async function GET(req) {
  const g = await staffGuard("orders:view");
  if (g.error) return g.error;
  const q = new URL(req.url).searchParams;
  const status = q.get("status"),
    active = q.get("active") === "1";
  const rows = (await listOrders(g.staff, 200))
    .filter((o) => (!status || o.status === status) && (!active || !["completed", "cancelled"].includes(o.status)))
    .map(orderRow);
  return json({ items: rows });
}
