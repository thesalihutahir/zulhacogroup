import { json, bad, readJson, staffGuard } from "@/lib/api";
import { db, snap } from "@/lib/firebase-admin";
import { can } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { price, quoteLines } from "@/lib/core/pricing.js";
import { priceView } from "@/lib/core/pricing-form.js";

export const dynamic = "force-dynamic";

/** The website's own price calculation (lib/core/pricing.js) for the app, with the sums ready to show.
 *  Reads only; nothing is saved. Body: { itemId, qty, options: [index], urgent, design, size: { w, h } }. */
export async function POST(req) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const b = await readJson(req);
  const id = String(b?.itemId || "");
  const d = id && !id.includes("/") ? await db().collection("priceItems").doc(id).get() : null;
  if (!d?.exists) return bad("Item not found", 404);
  const item = snap(d);
  if (!can(g.staff, "quotes:pricing", item.division) && !can(g.staff, "quotes:create", item.division))
    return bad("Not allowed", 403);
  const rules = (await getSettings()).pricingRules || {};
  const options = (Array.isArray(b.options) ? b.options : []).filter((i) => Number.isInteger(i)).slice(0, 50);
  const p = price(item, Math.max(0, Math.round(Number(b.qty) || 0)), {
    options,
    rules,
    urgent: !!b.urgent,
    design: Math.max(0, Number(b.design) || 0),
    size: b.size,
  });
  return json({ price: p, view: priceView(p), lines: p.unitPrice > 0 || p.designFee ? quoteLines(item, p) : [] });
}
