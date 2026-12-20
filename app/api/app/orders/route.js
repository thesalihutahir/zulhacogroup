import { json, staffGuard } from "@/lib/api";
import { listOrders } from "@/lib/queries";
import { divisions } from "@/lib/content";
import { ORDER_STATUS, ORDER_FLOW } from "@/lib/constants";
import { orderRow } from "@/lib/core/app-shape.js";
import { orderListRow, boardColumns } from "@/lib/core/orders-list.js";

export const dynamic = "force-dynamic";

/** The Orders page for the Android app: the same rows as /admin/orders, plus labels and each division's board columns.
 *  ?status=ready filters; ?active=1 hides completed and cancelled. */
export async function GET(req) {
  const g = await staffGuard("orders:view");
  if (g.error) return g.error;
  const q = new URL(req.url).searchParams;
  const status = q.get("status"),
    active = q.get("active") === "1";
  const items = (await listOrders(g.staff))
    .filter((o) => (!status || o.status === status) && (!active || !["completed", "cancelled"].includes(o.status)))
    .map((o) => ({ ...orderRow(o), ...orderListRow(o) })); // orderRow keeps the fields older app builds read
  return json({
    items,
    statusLabels: ORDER_STATUS,
    divisions: divisions.map((d) => ({ value: d.slug, label: d.name })),
    board: Object.fromEntries(
      [...Object.keys(ORDER_FLOW), ...divisions.map((d) => d.slug)].map((k) => [k, boardColumns(k)])
    ),
  });
}
