import { requireStaff } from "@/lib/session";
import { marketingGate } from "@/lib/marketing-nav";
import { loadBroadcastsView } from "@/lib/marketing-page";
import MarketingNav from "@/components/admin/marketing/MarketingNav";
import BroadcastManager from "@/components/admin/marketing/BroadcastManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Broadcasts" };
export default async function Broadcasts() {
  const staff = await requireStaff("marketing:broadcast");
  const tabs = await marketingGate(staff);
  const { items, audience } = await loadBroadcastsView();
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.25rem] !font-semibold !tracking-[-0.02em]">Broadcasts</h1>
        <p className="text-muted">News and offers, sent only to customers who agreed to receive them.</p>
      </div>
      <MarketingNav tabs={tabs} />
      <BroadcastManager items={items} audience={audience} />
    </div>
  );
}
