import { json, bad, staffGuard } from "@/lib/api";
import { loadPayslip } from "@/lib/doc-pages";
import { documentData } from "@/lib/core/doc-sheet.js";
import { naira } from "@/lib/format";
import site from "@/lib/site.json";

export const dynamic = "force-dynamic";

/** A payslip for the app: the document, its deductions and the net pay line. */
export async function GET(req, { params }) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const v = await loadPayslip(g.staff, (await params).id);
  if (v.missing) return bad("Payslip not found", 404);
  if (v.denied) return bad("You do not have permission for this action", 403);
  return json({
    back: v.back,
    doc: documentData(v.doc, site.company, naira),
    deductions: v.deductions,
    netPay: naira(v.net),
  });
}
