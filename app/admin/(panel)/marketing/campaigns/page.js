import { requireStaff } from "@/lib/session";
import { listRequests, listOrders } from "@/lib/queries";
import { marketingGate } from "@/lib/marketing-nav";
import { loadCampaigns } from "@/lib/marketing";
import { attributionStats } from "@/lib/core/metrics.js";
import { divisions } from "@/lib/content";
import { can, visibleDivisions } from "@/lib/rbac";
import { siteUrl } from "@/lib/api";
import MarketingNav from "@/components/admin/marketing/MarketingNav";
import CampaignManager from "@/components/admin/marketing/CampaignManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Campaigns" };
export default async function Campaigns() {
  const staff = await requireStaff("marketing:campaigns");
  const tabs = await marketingGate(staff);
  const [requests, orders, all] = await Promise.all([
    listRequests(staff, 400),
    listOrders(staff, 400).catch(() => []),
    loadCampaigns(),
  ]);
  const vis = visibleDivisions(staff, "marketing:campaigns");
  const stats = Object.fromEntries(
    attributionStats(requests, orders, (r) => r.attribution?.code).map((x) => [x.key, x])
  );
  const rows = all
    .filter((c) => !vis || vis.includes(c.division) || c.division === "group")
    .map((c) => ({
      code: c.code || c.id,
      name: c.name,
      division: c.division,
      channel: c.channel,
      startsAt: c.startsAt || "",
      endsAt: c.endsAt || "",
      notes: c.notes || "",
      active: c.active !== false,
      requests: stats[c.code || c.id]?.requests || 0,
      won: stats[c.code || c.id]?.won || 0,
      value: stats[c.code || c.id]?.value || 0,
    }));
  const mine = divisions.filter((d) => !vis || vis.includes(d.slug));
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Campaigns</h1>
        <p className="text-muted">Give each post, flyer or message its own link, then see what it brought in.</p>
      </div>
      <MarketingNav tabs={tabs} />
      <CampaignManager
        campaigns={rows}
        divisions={mine.map((d) => ({ slug: d.slug, name: d.name }))}
        siteUrl={siteUrl()}
        canEdit={can(staff, "marketing:campaigns")}
      />
    </div>
  );
}
