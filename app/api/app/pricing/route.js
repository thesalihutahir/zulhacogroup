import { json, bad, staffGuard } from "@/lib/api";
import { loadPricing } from "@/lib/pricing-page";
import { pricingRules, smallest } from "@/lib/core/pricing.js";
import { itemRow, ruleGroups } from "@/lib/core/pricing-form.js";

export const dynamic = "force-dynamic";

/** Prices for the app: the items with their list rows, who may change them, and the rules ready to show. The price for a
 *  quantity comes from POST /api/app/price; saving goes to POST /api/admin/pricing, as on the website. */
export async function GET() {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const d = await loadPricing(g.staff);
  if (!d) return bad("You cannot see prices", 403);
  return json({
    items: d.items.map((it) => ({
      ...it,
      row: itemRow(it, "cost" in it),
      // For apps from before 29 Dec 2026, which draw their own row.
      fromQty: smallest(it),
      unitPrice: it.prices[0]?.each || 0,
    })),
    divisions: d.divisions,
    editDivisions: d.editDivisions,
    groups: d.groups,
    canRules: d.canRules,
    suggestPct: pricingRules(d.rules).suggestPct,
    rules: ruleGroups(d.rules),
  });
}
