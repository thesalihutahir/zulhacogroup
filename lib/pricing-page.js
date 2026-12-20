import { db, snap } from "@/lib/firebase-admin";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { divisions } from "@/lib/content";

const union = (a, b) => (a === null || b === null ? null : [...new Set([...a, ...b])]);

/** Pricing page data (website page and /api/app/pricing). Returns null when the person may not see prices. */
export async function loadPricing(staff) {
  if (!can(staff, "quotes:pricing") && !can(staff, "quotes:create")) return null;
  const vis = union(visibleDivisions(staff, "quotes:pricing"), visibleDivisions(staff, "quotes:create"));
  const [s, settings] = await Promise.all([db().collection("priceItems").limit(1000).get(), getSettings()]);
  const items = s.docs
    .map(snap)
    .filter((x) => !vis || vis.includes(x.division))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(({ createdAt, updatedAt, ...x }) => x);
  return {
    items,
    divisions: divisions
      .filter((d) => !vis || vis.includes(d.slug))
      .map((d) => ({ slug: d.slug, name: d.name.replace("Zulhaco ", "") })),
    editDivisions: visibleDivisions(staff, "quotes:pricing"),
    rules: settings.pricingRules || {},
    canRules: staff.director === true || can(staff, "settings:business"),
  };
}
