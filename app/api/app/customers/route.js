import { json, staffGuard } from "@/lib/api";
import { loadCustomers } from "@/lib/customers-page";

export const dynamic = "force-dynamic";

/** Customers for the app, as the website lists them. */
export async function GET() {
  const g = await staffGuard("customers:view");
  if (g.error) return g.error;
  return json({ items: await loadCustomers() });
}
