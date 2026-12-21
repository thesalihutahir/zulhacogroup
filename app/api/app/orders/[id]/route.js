import { json, bad, staffGuard } from "@/lib/api";
import { loadOrderPage } from "@/lib/order-page";
import { orderForApp } from "@/lib/app-order";

export const dynamic = "force-dynamic";

/** One order for the app. Since the job flow (21 Dec 2026) the app opens the job page (requestId) instead,
 *  as the website does; orders made without a request still open here. */
export async function GET(_req, { params }) {
  const g = await staffGuard("orders:view");
  if (g.error) return g.error;
  const { id } = await params;
  const p = await loadOrderPage(g.staff, id);
  if (!p) return bad("Not found", 404);
  return json(orderForApp(p));
}
