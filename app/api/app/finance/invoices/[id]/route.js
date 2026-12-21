import { json, bad, staffGuard } from "@/lib/api";
import { loadInvoice } from "@/lib/invoices-page";
import { documentData } from "@/lib/core/doc-sheet.js";
import { naira } from "@/lib/format";
import site from "@/lib/site.json";

export const dynamic = "force-dynamic";

/** One invoice for the app: ?view=receipt or ?view=credit&cn=ID, as on the website. */
export async function GET(req, { params }) {
  const g = await staffGuard("invoices:view");
  if (g.error) return g.error;
  const { id } = await params;
  const v = await loadInvoice(g.staff, id, Object.fromEntries(new URL(req.url).searchParams));
  if (v.notFound) return bad("Invoice not found", 404);
  return json({ ...v, doc: documentData(v.doc, site.company, naira) });
}
