import { json, bad, staffGuard } from "@/lib/api";
import { loadPricing } from "@/lib/pricing-page";
import { price, pricingRules } from "@/lib/core/pricing.js";
import { RULE_FIELDS, rulesForm, sampleQty, productRow } from "@/lib/core/pricing-form.js";

export const dynamic = "force-dynamic";

/** Pricing for the app: products with their list rows, who may edit, and the rules form. Prices for a quantity
 *  come from POST /api/app/price; saving goes to POST /api/admin/pricing, as on the website. */
export async function GET() {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const d = await loadPricing(g.staff);
  if (!d) return bad("You cannot see prices", 403);
  const R = pricingRules(d.rules);
  return json({
    items: d.items.map((it) => {
      const p = price(it, sampleQty(it), { rules: d.rules });
      return { ...it, row: productRow(it, p), sampleQty: sampleQty(it), fromQty: p.qty, unitPrice: p.unitPrice };
    }),
    divisions: d.divisions,
    editDivisions: d.editDivisions,
    canRules: d.canRules,
    rulesForm: rulesForm(d.rules),
    ruleFields: RULE_FIELDS.map(([key, label, hint]) => ({ key, label, hint })),
    defaults: { overheadPct: R.overheadPct, profitPct: R.profitPct },
  });
}
