import { json, bad, staffGuard } from "@/lib/api";
import { loadPayroll } from "@/lib/payroll-page";
import { lastMonths, monthLabel } from "@/lib/kpis";
import { currentMonth } from "@/lib/core/metrics.js";

export const dynamic = "force-dynamic";

/** Payroll home for the app: the website page's data plus the months a new run can be for. */
export async function GET() {
  const g = await staffGuard();
  if (g.error) return g.error;
  const v = await loadPayroll(g.staff);
  if (v.off) return bad("This module is switched off.", 404);
  if (v.denied) return bad("You do not have access to this.", 403);
  return json({
    ...v,
    months: lastMonths(6).map((m) => ({ value: m, label: monthLabel(m) })),
    currentMonth: currentMonth(),
  });
}
