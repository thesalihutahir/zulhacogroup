import { json, bad, staffGuard } from "@/lib/api";
import { can } from "@/lib/rbac";
import { loadNewJob } from "@/lib/jobs-page";
import { pricingRules } from "@/lib/core/pricing.js";
import { NEW_REQUEST_SOURCES } from "@/lib/core/requests-list.js";

export const dynamic = "force-dynamic";

/** What the app's New job screen needs, the same as /admin/jobs/new. Prices are worked out by /api/app/price. */
export async function GET(req) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  if (!can(g.staff, "requests:create")) return bad("You cannot add jobs", 403);
  const lead = new URL(req.url).searchParams.get("lead") || "";
  const { rules, priceList, ...d } = await loadNewJob(g.staff, lead.slice(0, 64));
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
      minQty: x.minQty || 0,
      options: (x.options || []).map((o) => ({ label: o.label })),
    })),
    sources: NEW_REQUEST_SOURCES,
  });
}
