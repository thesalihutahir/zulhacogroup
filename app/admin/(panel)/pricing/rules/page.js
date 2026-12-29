import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadPricing } from "@/lib/pricing-page";
import PageHead from "@/components/shell/PageHead";
import PriceRules from "@/components/admin/pricing/PriceRules";

export const dynamic = "force-dynamic";
export const metadata = { title: "Price rules" };

/** Prices > Price rules: seven lines, one number each. For directors. */
export default async function PriceRulesPage() {
  const d = await loadPricing(await requireStaff());
  if (!d?.canRules) redirect("/admin?denied=1");
  return (
    <div>
      <PageHead title="Price rules" sub="Tap one to change it" back="/admin/pricing" backOnWide />
      <PriceRules rules={d.rules} />
    </div>
  );
}
