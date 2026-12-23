import { requireStaff } from "@/lib/session";
import { marketingGate } from "@/lib/marketing-nav";
import { loadCampaignsView } from "@/lib/marketing-page";
import MarketingNav from "@/components/admin/marketing/MarketingNav";
import CampaignManager from "@/components/admin/marketing/CampaignManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Campaigns" };
export default async function Campaigns() {
  const staff = await requireStaff("marketing:campaigns");
  const tabs = await marketingGate(staff);
  const v = await loadCampaignsView(staff);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">Campaigns</h1>
        <p className="text-muted">Give each post, flyer or message its own link, then see what it brought in.</p>
      </div>
      <MarketingNav tabs={tabs} />
      <CampaignManager campaigns={v.campaigns} divisions={v.divisions} canEdit={v.canEdit} />
    </div>
  );
}
