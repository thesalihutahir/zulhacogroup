import { requireStaff } from "@/lib/session";
import { listRequests, listOrders } from "@/lib/queries";
import { marketingGate } from "@/lib/marketing-nav";
import { loadCampaigns, loadTestimonials, loadPosts, seoIssues } from "@/lib/marketing";
import { attributionStats, DAY } from "@/lib/core/metrics.js";
import { naira } from "@/lib/format";
import MarketingNav from "@/components/admin/marketing/MarketingNav";
import { Panel, Stat, BarList, Grid } from "@/components/dashboards/widgets";
import { DataTable, EmptyState } from "@/components/ui/core";
import { can } from "@/lib/rbac";

export const dynamic = "force-dynamic";
export const metadata = { title: "Marketing" };
export default async function Marketing() {
  const staff = await requireStaff("marketing:view");
  const tabs = await marketingGate(staff),
    now = Date.now();
  const [requests, orders, campaigns, testimonials, posts, issues] = await Promise.all([
    listRequests(staff, 400),
    listOrders(staff, 400).catch(() => []),
    loadCampaigns(),
    loadTestimonials(),
    loadPosts(),
    can(staff, "marketing:seo") ? seoIssues() : Promise.resolve([]),
  ]);
  const recent = requests.filter((r) => (r.createdMs || 0) > now - 30 * DAY);
  const bySource = attributionStats(recent, orders, (r) => r.attribution?.source || "unknown");
  const byCode = Object.fromEntries(
    attributionStats(requests, orders, (r) => r.attribution?.code).map((x) => [x.key, x])
  );
  const tracked = recent.filter((r) => r.attribution?.source && r.attribution.source !== "direct").length;
  const monthStart = new Date(now + 3600000).toISOString().slice(0, 8) + "01";
  const published = posts.filter(
    (p) => p.published && new Date(p.date || 0).toISOString().slice(0, 10) >= monthStart
  ).length;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Marketing</h1>
        <p className="text-muted">Where leads come from and what is working.</p>
      </div>
      <MarketingNav tabs={tabs} />
      <Grid>
        <Stat label="Requests, last 30 days" value={recent.length} icon="list" />
        <Stat label="From a tracked source" value={tracked} icon="megaphone" hint="Not “direct”" />
        <Stat
          label="Feedback waiting"
          value={testimonials.filter((t) => t.status === "pending").length}
          icon="star"
          tone={testimonials.some((t) => t.status === "pending") ? "warning" : ""}
        />
        <Stat
          label="SEO issues"
          value={issues.length}
          icon="search"
          tone={issues.length ? "warning" : ""}
          hint={`${published} posts published this month`}
        />
      </Grid>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Lead sources (30 days)">
          <BarList rows={bySource.map((x) => ({ label: x.key, value: x.requests }))} empty="No requests yet." />
        </Panel>
        <Panel title="Source performance">
          {bySource.length ? (
            <DataTable
              columns={[
                { key: "key", label: "Source" },
                { key: "requests", label: "Requests" },
                { key: "won", label: "Won" },
                { key: "value", label: "Order value", render: (x) => naira(x.value) },
              ]}
              rows={bySource.map((x) => ({ ...x, id: x.key }))}
            />
          ) : (
            <EmptyState icon="chart" title="No data yet" />
          )}
        </Panel>
      </div>
      <Panel title="Campaigns">
        {campaigns.length ? (
          <DataTable
            columns={[
              { key: "name", label: "Campaign" },
              { key: "channel", label: "Channel" },
              { key: "requests", label: "Requests", render: (c) => byCode[c.code]?.requests || 0 },
              { key: "won", label: "Won", render: (c) => byCode[c.code]?.won || 0 },
              { key: "value", label: "Order value", render: (c) => naira(byCode[c.code]?.value || 0) },
            ]}
            rows={campaigns.map((c) => ({ ...c, id: c.code }))}
          />
        ) : (
          <p className="text-sm text-muted">No campaigns yet. Create one under Campaigns to get a trackable link.</p>
        )}
      </Panel>
    </div>
  );
}
