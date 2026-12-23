import { requireStaff } from "@/lib/session";
import { marketingGate } from "@/lib/marketing-nav";
import { loadMarketingOverview } from "@/lib/marketing-page";
import MarketingNav from "@/components/admin/marketing/MarketingNav";
import { Panel, Stat, BarList, Grid } from "@/components/dashboards/widgets";
import { DataTable, EmptyState } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Marketing" };
export default async function Marketing() {
  const staff = await requireStaff("marketing:view");
  const tabs = await marketingGate(staff);
  const { stats, sources, campaigns } = await loadMarketingOverview(staff);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">Marketing</h1>
        <p className="text-muted">Where leads come from and what is working.</p>
      </div>
      <MarketingNav tabs={tabs} />
      <Grid>
        {stats.map((s) => (
          <Stat key={s.key} label={s.label} value={s.value} icon={s.icon} hint={s.hint} tone={s.tone} />
        ))}
      </Grid>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Lead sources (30 days)">
          <BarList rows={sources.map((x) => ({ label: x.key, value: x.requests }))} empty="No requests yet." />
        </Panel>
        <Panel title="Source performance">
          {sources.length ? (
            <DataTable
              columns={[
                { key: "key", label: "Source" },
                { key: "requests", label: "Requests" },
                { key: "won", label: "Won" },
                { key: "value", label: "Order value", render: (x) => x.valueText },
              ]}
              rows={sources}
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
              { key: "requests", label: "Requests" },
              { key: "won", label: "Won" },
              { key: "value", label: "Order value", render: (c) => c.valueText },
            ]}
            rows={campaigns}
          />
        ) : (
          <p className="text-sm text-muted">No campaigns yet. Create one under Campaigns to get a trackable link.</p>
        )}
      </Panel>
    </div>
  );
}
