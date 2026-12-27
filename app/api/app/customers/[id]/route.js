import { json, bad, staffGuard } from "@/lib/api";
import { loadCustomer } from "@/lib/customers-page";

export const dynamic = "force-dynamic";

/** One customer for the app: what they owe, their jobs, payments and files, as on /admin/customers/[id]. */
export async function GET(_req, { params }) {
  const g = await staffGuard("customers:view");
  if (g.error) return g.error;
  const c = await loadCustomer(g.staff, (await params).id);
  return c ? json(c) : bad("Customer not found", 404);
}
