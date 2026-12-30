import { db, snap } from "@/lib/firebase-admin";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { divisions, getServices } from "@/lib/content";
import { withoutCost } from "@/lib/core/pricing.js";
import { readItems } from "@/lib/core/pricing-form.js";

/** The website pages an item can show on, by division: { prints: [{ slug, title }] }. Zulhaco Aid sells nothing. */
export const groupsOf = (services) =>
  Object.fromEntries(
    divisions
      .filter((d) => d.slug !== "aid")
      .map((d) => [
        d.slug,
        services.filter((x) => x.division === d.slug).map((x) => ({ slug: x.slug, title: x.title })),
      ])
  );

const union = (a, b) => (a === null || b === null ? null : [...new Set([...a, ...b])]);

/** Pricing page data (website page and /api/app/pricing). Returns null when the person may not see prices. */
export async function loadPricing(staff) {
  if (!can(staff, "quotes:pricing") && !can(staff, "quotes:create")) return null;
  const vis = union(visibleDivisions(staff, "quotes:pricing"), visibleDivisions(staff, "quotes:create"));
  const [s, settings, services] = await Promise.all([
    db().collection("priceItems").limit(1000).get(),
    getSettings(),
    getServices(),
  ]);
  const rules = settings.pricingRules || {},
    editDivisions = visibleDivisions(staff, "quotes:pricing");
  const mine = (d) => editDivisions === null || editDivisions.includes(d);
  // What things cost us goes only to the people who set that division's prices.
  const items = readItems(s.docs.map(snap), rules)
    .filter((x) => !vis || vis.includes(x.division))
    .map(({ createdAt, updatedAt, updatedBy, ...x }) => (mine(x.division) ? x : withoutCost(x, rules)));
  return {
    items,
    divisions: divisions
      .filter((d) => !vis || vis.includes(d.slug))
      .map((d) => ({ slug: d.slug, name: d.name.replace("Zulhaco ", "") })),
    editDivisions,
    groups: groupsOf(services),
    rules,
    canRules: staff.director === true || can(staff, "settings:business"),
  };
}
