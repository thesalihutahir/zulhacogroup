import { json, bad, staffGuard } from "@/lib/api";
import { can } from "@/lib/rbac";
import { loadNewJob } from "@/lib/jobs-page";
import { pricingRules, smallest } from "@/lib/core/pricing.js";
import { NEW_REQUEST_SOURCES } from "@/lib/core/requests-list.js";

export const dynamic = "force-dynamic";

/** What the app's New job screen needs, the same as /admin/jobs/new. Prices are worked out by /api/app/price. */
export async function GET(req) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  if (!can(g.staff, "requests:create")) return bad("You cannot add jobs", 403);
  const q = new URL(req.url).searchParams,
    id = (k) => (q.get(k) || "").slice(0, 128);
  const { rules, priceList, ...d } = await loadNewJob(g.staff, id("lead"), id("customer"));
  const { designMin, urgentPct } = pricingRules(rules);
  return json({
    ...d,
    designMin,
    urgentPct,
    // Names and extras only: what a job costs us stays on the server.
    priceList: priceList.map((x) => ({
      id: x.id,
      name: x.name,
      division: x.division,
      sold: x.sold,
      minQty: x.sold === "size" ? 0 : smallest(x),
      options: x.options.map((o) => ({ label: o.label, price: o.price })),
    })),
    sources: NEW_REQUEST_SOURCES,
  });
}
