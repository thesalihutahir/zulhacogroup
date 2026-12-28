import { json, bad, staffGuard } from "@/lib/api";
import { financeAccess, financeView, loadStatement } from "@/lib/finance-page";
import { loadIncome } from "@/lib/income-page";
import { sheetData } from "@/lib/core/doc-sheet.js";
import site from "@/lib/site.json";

export const dynamic = "force-dynamic";

/** For the app: Income and expenses (?p=|last|year), or with ?view=pl|tb|bs a statement (from, to, division). */
export async function GET(req) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const access = await financeAccess(g.staff);
  if (!access) return bad("Finance is switched off.", 404);
  const q = Object.fromEntries(new URL(req.url).searchParams),
    view = financeView(access, q.view);
  if (!view) {
    const d = await loadIncome(g.staff, q.p);
    return d
      ? json({ ...d, canStatements: access.canStatements })
      : bad("You do not have permission for this action", 403);
  }
  const s = await loadStatement(g.staff, q, view);
  return json({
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
