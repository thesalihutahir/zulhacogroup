import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadPricing } from "@/lib/pricing-page";
import PricingView from "@/components/admin/pricing/PricingView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pricing" };

/** Price list: what each product costs us, and the profit on top. Quotes are priced from it automatically. */
export default async function Pricing() {
  const d = await loadPricing(await requireStaff());
  if (!d) redirect("/admin?denied=1");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">Pricing</h1>
        <p className="text-muted">
          What each product costs you and the profit you add. Quotes use this list to price any quantity automatically.
        </p>
      </div>
      <PricingView
        items={d.items}
        divisions={d.divisions}
        editDivisions={d.editDivisions}
        rules={d.rules}
        canRules={d.canRules}
      />
    </div>
  );
}
