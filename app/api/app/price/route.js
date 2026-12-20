import { json, bad, readJson, staffGuard } from "@/lib/api";
import { db, snap } from "@/lib/firebase-admin";
import { can } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { price, quoteLines } from "@/lib/core/pricing.js";
import { asItem, priceView } from "@/lib/core/pricing-form.js";

export const dynamic = "force-dynamic";

/** The website's own price calculation (lib/core/pricing.js) for the app, with the calculator's text ready.
 *  Reads only; nothing is saved. Body: { itemId | item, qty, options: [index], urgent, design }.
 *  `item` is a product form not yet saved (the Try it box on Pricing), for people who edit that division's prices. */
export async function POST(req) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const b = await readJson(req);
  let item;
  if (b?.item && typeof b.item === "object") {
    item = asItem(b.item);
    if (!can(g.staff, "quotes:pricing", item.division)) return bad("Not allowed", 403);
  } else {
    const d = await db()
      .collection("priceItems")
      .doc(String(b?.itemId || ""))
      .get();
    item = d.exists ? snap(d) : null;
    if (!item) return bad("Product not found", 404);
    const pricer = can(g.staff, "quotes:pricing", item.division);
    if (item.active === false && !pricer) return bad("Product not found", 404);
    if (!pricer && !can(g.staff, "quotes:create", item.division)) return bad("Not allowed", 403);
  }
  const rules = (await getSettings()).pricingRules || {};
  const options = (Array.isArray(b.options) ? b.options : []).filter((i) => Number.isInteger(i)).slice(0, 50);
  const p = price(item, Math.max(0, Math.round(Number(b.qty) || 0)), {
    options,
    rules,
    urgent: !!b.urgent,
    design: Math.max(0, Number(b.design) || 0),
  });
  return json({ price: p, view: priceView(p), lines: p.qty > 0 ? quoteLines(item, p) : [] });
}
