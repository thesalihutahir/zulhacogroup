import { redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { divisions } from "@/lib/content";
import PricingView from "@/components/admin/pricing/PricingView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pricing" };

const union = (a, b) => (a === null || b === null ? null : [...new Set([...a, ...b])]);

/** Price list: what each product costs us, and the profit on top. Quotes are priced from it automatically. */
export default async function Pricing() {
  const staff = await requireStaff();
  if (!can(staff, "quotes:pricing") && !can(staff, "quotes:create")) redirect("/admin?denied=1");
  const vis = union(visibleDivisions(staff, "quotes:pricing"), visibleDivisions(staff, "quotes:create"));
  const [s, settings] = await Promise.all([db().collection("priceItems").limit(1000).get(), getSettings()]);
  const items = s.docs
    .map(snap)
    .filter((x) => !vis || vis.includes(x.division))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(({ createdAt, updatedAt, ...x }) => x);
  const editDivs = visibleDivisions(staff, "quotes:pricing");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.5rem] !font-semibold !tracking-[-0.02em]">Pricing</h1>
        <p className="text-muted">
          What each product costs you and the profit you add. Quotes use this list to price any quantity automatically.
        </p>
      </div>
      <PricingView
        items={items}
        divisions={divisions
          .filter((d) => !vis || vis.includes(d.slug))
          .map((d) => ({ slug: d.slug, name: d.name.replace("Zulhaco ", "") }))}
        editDivisions={editDivs}
        rules={settings.pricingRules || { minMarginPct: null, unitRoundTo: 1 }}
        canRules={can(staff, "settings:business")}
      />
    </div>
  );
}
