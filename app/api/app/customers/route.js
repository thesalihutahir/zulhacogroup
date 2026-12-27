import { json, staffGuard } from "@/lib/api";
import { loadCustomerList, loadCustomers } from "@/lib/customers-page";

export const dynamic = "force-dynamic";

/** Customers for the app. ?v=2: the list with jobs and what each owes, as on /admin/customers. Without it: the plain
 *  cards that app builds before 40 draw. */
export async function GET(req) {
  const g = await staffGuard("customers:view");
  if (g.error) return g.error;
  if (new URL(req.url).searchParams.get("v") === "2") return json(await loadCustomerList(g.staff));
  return json({ items: await loadCustomers() });
}
