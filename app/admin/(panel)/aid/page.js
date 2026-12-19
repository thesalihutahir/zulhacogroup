import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { AID_FUNDS } from "@/lib/constants";
import { fmtDate, naira } from "@/lib/format";
import { Panel, Stat, Grid } from "@/components/dashboards/widgets";
import { DataTable } from "@/components/ui/core";
import AidTabs from "@/components/admin/AidTabs";

export const dynamic = "force-dynamic";
export const metadata = { title: "Aid funds" };
export default async function AidFunds() {
  const staff = await requireStaff("donations:view");
  const showDonors = can(staff, "donations:manage");
  const [ds, es] = await Promise.all([
    db().collection("donations").orderBy("createdAt", "desc").limit(1000).get(),
    db().collection("expenses").where("division", "==", "aid").limit(500).get(),
  ]);
  const gifts = ds.docs.map(snap).filter((d) => d.status === "success"),
    spend = es.docs.map(snap).filter((e) => ["approved", "paid"].includes(e.status));
  const funds = AID_FUNDS.map((f) => {
    const raised = gifts.filter((g) => (g.fund || "General") === f).reduce((s, g) => s + g.amount, 0),
      spent = spend.filter((e) => (e.fund || "General") === f).reduce((s, e) => s + e.amount, 0);
    return { f, raised, spent, balance: raised - spent };
  });
  const raised = funds.reduce((s, x) => s + x.raised, 0),
    spent = funds.reduce((s, x) => s + x.spent, 0);
  const donors = Object.values(
    gifts.reduce((m, g) => {
      const k = g.email || g.reference,
        e =
          m[k] ||
          (m[k] = {
            key: k,
            id: k,
            name: g.anonymous ? "Anonymous" : g.name || (showDonors ? g.email : "Donor"),
            email: g.email,
            total: 0,
            count: 0,
            last: 0,
            anonymous: !!g.anonymous,
          });
      e.total += g.amount;
      e.count++;
      e.last = Math.max(e.last, g.createdAt || 0);
      return m;
    }, {})
  )
    .sort((a, b) => b.total - a.total)
    .slice(0, 25);
  return (
    <div className="space-y-5">
      <div>
        <AidTabs current="/admin/aid" />
        <h1 className="mt-4 !text-[1.375rem] !font-semibold !tracking-[-0.02em]">Aid funds</h1>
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
        <Stat label="Gifts" value={gifts.length} icon="users" />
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
