import { json, bad, staffGuard } from "@/lib/api";
import { financeAccess, financeView, loadFinanceOverview, overviewForApp, loadStatement } from "@/lib/finance-page";
import { sheetData } from "@/lib/core/doc-sheet.js";
import site from "@/lib/site.json";

export const dynamic = "force-dynamic";

/** The Finance page for the app: ?view=overview|pl|tb|bs, with p and d (overview) or from, to, division (statements). */
export async function GET(req) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const access = await financeAccess(g.staff);
  if (!access) return bad("Finance is switched off.", 404);
  if (!access.canOverview) return bad("You do not have permission for this action", 403);
  const q = Object.fromEntries(new URL(req.url).searchParams);
  const view = financeView(access, q.view);
  if (view === "overview") {
    const o = await loadFinanceOverview(g.staff, q);
    if (o.denied) return bad("You do not have permission for this action", 403);
    return json({ tabs: access.tabs, view, overview: overviewForApp(o) });
  }
  const s = await loadStatement(g.staff, q, view);
  return json({
    tabs: access.tabs,
    view,
    statement: {
      from: s.from,
      to: s.to,
      division: s.division,
      months: s.months,
      divisions: [
        ...(s.canGroup ? [{ value: "", label: "Group (all divisions)" }] : []),
        ...s.divisions.map((d) => ({ value: d.slug, label: d.name })),
      ],
      sheet: sheetData(s.sheet, site.company),
      blocks: s.blocks,
    },
  });
}
