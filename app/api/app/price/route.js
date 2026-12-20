import { json, bad, readJson, staffGuard } from "@/lib/api";
import { db, snap } from "@/lib/firebase-admin";
import { can } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { price, quoteLines } from "@/lib/core/pricing.js";

export const dynamic = "force-dynamic";

/** Price from list, for the app: the website's own calculation (lib/core/pricing.js) for one product, and the quote
 *  lines it adds. Reads only; nothing is saved. Body: { itemId, qty, options: [index], urgent, design }. */
export async function POST(req) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const b = await readJson(req);
  const d = await db().collection("priceItems").doc(String(b?.itemId || "")).get();
  const item = d.exists ? snap(d) : null;
  if (!item || item.active === false) return bad("Product not found", 404);
  if (!can(g.staff, "quotes:create", item.division)) return bad("Not allowed", 403);
  const rules = (await getSettings()).pricingRules || {};
  const options = (Array.isArray(b.options) ? b.options : []).filter((i) => Number.isInteger(i)).slice(0, 50);
  const p = price(item, Math.max(0, Math.round(Number(b.qty) || 0)), {
    options,
    rules,
    urgent: !!b.urgent,
    design: Math.max(0, Number(b.design) || 0),
  });
  return json({ price: p, lines: p.qty > 0 ? quoteLines(item, p) : [] });
}
