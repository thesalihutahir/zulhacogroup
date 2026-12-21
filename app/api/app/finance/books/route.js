import { json, bad, staffGuard } from "@/lib/api";
import { loadBooksPage } from "@/lib/books-page";
import { sheetData } from "@/lib/core/doc-sheet.js";
import site from "@/lib/site.json";

export const dynamic = "force-dynamic";

/** Monthly books for the app: ?month=2026-12&scope=group. Downloads use /api/admin/books (CSV) as on the website. */
export async function GET(req) {
  const g = await staffGuard("finance:reports_view");
  if (g.error) return g.error;
  const q = new URL(req.url).searchParams;
  const v = await loadBooksPage(g.staff, { month: q.get("month"), scope: q.get("scope") });
  if (v.denied) return bad("You do not have access to this.", 403);
  if (v.off) return bad("This module is switched off.", 404);
  return json({ ...v, sheet: sheetData(v.sheet, site.company) });
}
