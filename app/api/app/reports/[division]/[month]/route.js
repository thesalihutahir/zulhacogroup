import { json, bad, staffGuard } from "@/lib/api";
import { loadReport } from "@/lib/reports-page";
import { sheetData } from "@/lib/core/doc-sheet.js";
import site from "@/lib/site.json";

export const dynamic = "force-dynamic";

/** One monthly report for the app: the page data with the document sheet worked out for the native view. */
export async function GET(_req, { params }) {
  const g = await staffGuard("reports:view_division");
  if (g.error) return g.error;
  const { division, month } = await params;
  const r = await loadReport(g.staff, division, month);
  if (r?.notFound) return bad("Report not found", 404);
  if (r?.denied) return bad("Not allowed", 403);
  if (!r) return bad("Reports are switched off.", 404);
  return json({ ...r, sheet: sheetData(r.sheet, site.company) });
}
