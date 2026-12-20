import { json, bad, staffGuard } from "@/lib/api";
import { loadMyPay } from "@/lib/me-page";
import { payTotals, payslipStatus } from "@/lib/core/my-pay.js";

export const dynamic = "force-dynamic";

/** My pay for the app: totals and payslips (kobo, as stored) with the status badge ready. */
export async function GET() {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const slips = await loadMyPay(g.staff);
  if (!slips) return bad("Payroll is not switched on", 403);
  return json({
    totals: payTotals(slips),
    slips: slips.map((s) => ({ ...s, badge: payslipStatus(s) })),
  });
}
