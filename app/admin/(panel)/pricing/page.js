import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { loadPricing } from "@/lib/pricing-page";
import PricingView from "@/components/admin/pricing/PricingView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Prices" };

/** The price list. New jobs, quotes and the request form use it. */
export default async function Pricing({ searchParams }) {
  const staff = await requireStaff(),
    d = await loadPricing(staff),
    q = (await searchParams) || {};
  if (!d) redirect("/admin?denied=1");
  return (
    <PricingView
      items={d.items}
      divisions={d.divisions}
      editDivisions={d.editDivisions}
      groups={d.groups}
      rules={d.rules}
      canRules={d.canRules}
      canStart={can(staff, "requests:create")}
      start={{ item: String(q.item || ""), division: String(q.division || "") }}
    />
  );
}
