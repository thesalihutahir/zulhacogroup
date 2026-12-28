import { db, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, limited, sameOrigin } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import { price } from "@/lib/core/pricing.js";
import { takesRequests } from "@/lib/core/quote-divisions.js";

const LAGOS = 3600000;

/** The guide price on the request form: the price list's own total for this item and number, and nothing else about how
 *  it is made up. Our team still confirms the price before the customer pays. */
export async function POST(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  if (await limited(req, "request-price", 40, 60000, { shared: false })) return bad("Slow down a little.", 429);
  const b = await readJson(req);
  const qty = Math.floor(Number(b?.qty) || 0);
  if (qty < 1 || qty > 1e6 || typeof b?.item !== "string" || !b.item || b.item.includes("/"))
    return json({ total: null });
  const d = await db().collection("priceItems").doc(b.item.slice(0, 100)).get(),
    item = d.exists ? snap(d) : null,
    settings = await getSettings();
  if (!item || item.active === false || !takesRequests(settings, item.division)) return json({ total: null });
  // Needed in under 48 hours: the same urgent price the counter gives.
  const due = /^\d{4}-\d{2}-\d{2}$/.test(b.due || "") ? Date.parse(`${b.due}T18:00:00Z`) - LAGOS : null;
  const p = price(item, qty, {
    rules: settings.pricingRules || {},
    urgent: due !== null && due - Date.now() < 48 * 3600e3,
  });
  const small = Number(item.minQty) > qty;
  return json({ total: small || !(p.total > 0) ? null : p.total, urgent: p.urgent });
}
