import { json, bad, staffGuard } from "@/lib/api";
import { loadInvoices } from "@/lib/invoices-page";

export const dynamic = "force-dynamic";

/** Invoices for the app: the same rows as the website list. */
export async function GET() {
  const g = await staffGuard("invoices:view");
  if (g.error) return g.error;
  const v = await loadInvoices(g.staff);
  if (!v) return bad("Finance is switched off.", 404);
  return json(v);
}
