import { requireStaff } from "@/lib/session";
import { loadAid } from "@/lib/aid-page";
import { fmtDate, naira } from "@/lib/format";
import { Panel, Stat, Grid } from "@/components/dashboards/widgets";
import { DataTable } from "@/components/ui/core";
import AidTabs from "@/components/admin/AidTabs";

export const dynamic = "force-dynamic";
export const metadata = { title: "Aid funds" };
export default async function AidFunds() {
  const staff = await requireStaff("donations:view");
  const { funds, raised, spent, gifts, donors, showDonors } = await loadAid(staff);
  return (
    <div className="space-y-5">
      <div>
        <AidTabs current="/admin/aid" />
        <h1 className="mt-4 !text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">
          Aid funds
        </h1>
        <p className="text-muted">
          What has been given, where it was directed, and what has been spent. Based on confirmed online donations and
          approved or paid Aid expenses.
        </p>
      </div>
      <Grid cols="sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Raised" value={raised} format="naira" icon="heart" />
        <Stat label="Spent" value={spent} format="naira" icon="wallet" />
        <Stat
          label="Balance"
          value={raised - spent}
          format="naira"
          icon="chart"
          tone={raised - spent < 0 ? "danger" : ""}
        />
        <Stat label="Gifts" value={gifts} icon="users" />
      </Grid>
      <Panel title="By fund">
        <DataTable
          rows={funds.map((x) => ({ ...x, id: x.f }))}
          columns={[
            { key: "f", label: "Fund" },
            { key: "raised", label: "Raised", render: (x) => naira(x.raised) },
            { key: "spent", label: "Spent", render: (x) => naira(x.spent) },
            {
              key: "balance",
              label: "Balance",
              render: (x) => <span className={x.balance < 0 ? "text-danger-fg" : ""}>{naira(x.balance)}</span>,
            },
          ]}
        />
        <p className="mt-3 text-xs text-muted">
          Online donations only. Gifts received by transfer or cash are not included until recorded elsewhere.
        </p>
      </Panel>
      <Panel title="Donors">
        {donors.length ? (
          <DataTable
            rows={donors}
            columns={[
              { key: "name", label: "Donor" },
              ...(showDonors
                ? [{ key: "email", label: "Email", render: (d) => (d.anonymous ? "Hidden" : d.email) }]
                : []),
              { key: "count", label: "Gifts" },
              { key: "total", label: "Total", render: (d) => naira(d.total) },
              { key: "last", label: "Latest", render: (d) => fmtDate(d.last).split(",")[0] },
            ]}
          />
        ) : (
          <p className="text-sm text-muted">No confirmed donations yet.</p>
        )}
      </Panel>
    </div>
  );
}
