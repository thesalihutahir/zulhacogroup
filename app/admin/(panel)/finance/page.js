import { redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions as DIVS } from "@/lib/content";
import { loadBalances } from "@/lib/ledger";
import { fromMinor } from "@/lib/core/ledger.js";
import { currentMonth, monthBounds } from "@/lib/core/metrics.js";
import { financeOverview, periodFor, cashEffect } from "@/lib/core/finance-overview.js";
import { fmtDate } from "@/lib/format";
import FinanceOverview from "@/components/admin/finance/FinanceOverview";
import FinanceTabs from "@/components/admin/finance/FinanceTabs";
import Statements from "@/components/admin/finance/Statements";

export const dynamic = "force-dynamic";
export const metadata = { title: "Finance" };
const PRESETS = ["month", "quarter", "half", "year"];
const label = (m) =>
  new Date(`${m}-01T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

const STATEMENTS = ["pl", "tb", "bs"];

/** One Finance page: the overview first, then the statements as tabs (one place for money, not two). */
export default async function Finance({ searchParams }) {
  const me = await requireStaff(null);
  if (!moduleOn(await getSettings(), "finance")) redirect("/admin");
  const q = await searchParams;
  const canStatements = can(me, "finance:reports_view"),
    groupStatements = canStatements && visibleDivisions(me, "finance:reports_view") === null;
  const canOverview =
    canStatements ||
    visibleDivisions(me, "finance:ledger_view") === null ||
    (visibleDivisions(me, "finance:ledger_view") || []).length > 0;
  if (!canOverview) redirect("/admin?denied=1");
  let view = STATEMENTS.includes(q?.view) && canStatements ? q.view : "overview";
  if (view === "bs" && !groupStatements) view = "pl";
  const tabs = [
    { id: "overview", label: "Overview" },
    ...(canStatements
      ? [
          { id: "pl", label: "Profit and loss" },
          { id: "tb", label: "Trial balance" },
        ]
      : []),
    ...(groupStatements ? [{ id: "bs", label: "Balance sheet" }] : []),
  ];
  return (
    <div className="space-y-5">
      <div className="space-y-4 print:hidden">
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Finance</h1>
        <FinanceTabs tabs={tabs} current={view} />
      </div>
      {view === "overview" ? await Overview({ me, q }) : await Statements({ staff: me, q, view })}
    </div>
  );
}

async function Overview({ me, q }) {
  // Group-wide for the CEO/CFO; division finance staff see only their divisions.
  const wide =
    (can(me, "finance:reports_view") && visibleDivisions(me, "finance:reports_view") === null) ||
    visibleDivisions(me, "finance:ledger_view") === null;
  const vis = wide ? null : visibleDivisions(me, "finance:ledger_view") || [];
  if (!wide && !vis.length) redirect("/admin?denied=1");

  const preset = PRESETS.includes(q?.p) ? q.p : "month";
  const options = wide
    ? [
        { value: "", label: "Whole group" },
        ...DIVS.map((d) => ({ value: d.slug, label: d.name })),
        { value: "group", label: "Head office" },
      ]
    : vis.map((s) => ({ value: s, label: DIVS.find((d) => d.slug === s)?.name || s }));
  const division = options.some((o) => o.value === q?.d) ? q.d || null : wide ? null : vis[0];

  const month = currentMonth(),
    period = periodFor(preset, month),
    [a, b] = monthBounds(month);
  const [rows, js, bs, es] = await Promise.all([
    loadBalances(),
    db().collection("journals").orderBy("date", "desc").limit(120).get(),
    db().collection("budgets").where("month", "==", month).get(),
    db().collection("expenses").orderBy("createdAt", "desc").limit(1000).get(),
  ]);
  const o = financeOverview(rows, { period, division });
  const toN = (x) => ({ ...x, value: fromMinor(x.value) });
  const data = {
    kpis: Object.fromEntries(Object.entries(o.kpis).map(([k, v]) => [k, toN(v)])),
    trend: o.trend.map((t) => ({
      month: t.month,
      income: fromMinor(t.income),
      expenses: fromMinor(t.expenses),
      profit: fromMinor(t.profit),
    })),
    breakdown: o.breakdown.map((p) => ({ ...p, amount: fromMinor(p.amount) })),
    totalSpend: fromMinor(o.totalSpend),
  };

  // Recent journals that moved cash, within what this person may see.
  const name = (s) =>
    s === "group" ? "Head office" : DIVS.find((d) => d.slug === s)?.name.replace("Zulhaco ", "") || s;
  const txns = js.docs
    .map(snap)
    .filter((j) => !j.reversed)
    .map((j) => {
      const divs = [...new Set((j.lines || []).map((l) => l.division || "group"))];
      if (vis && !divs.some((d) => vis.includes(d))) return null;
      const amount = cashEffect(j, division || (vis && vis.length === 1 ? vis[0] : null));
      if (!amount || (division && !divs.includes(division))) return null;
      return {
        id: j.id,
        memo: j.memo,
        date: fmtDate(j.date),
        division: divs.length === 1 ? name(divs[0]) : "",
        amount: fromMinor(amount),
      };
    })
    .filter(Boolean)
    .slice(0, 8);

  // Budget against approved and paid expenses this month, by category.
  const inScope = (d) => (division ? d === division : !vis || vis.includes(d));
  const plan = {},
    spent = {};
  bs.docs
    .map(snap)
    .filter((x) => inScope(x.division))
    .forEach((x) =>
      Object.entries(x.lines || {}).forEach(([c, v]) => {
        plan[c] = (plan[c] || 0) + Number(v || 0);
      })
    );
  es.docs
    .map(snap)
    .filter(
      (e) => ["approved", "paid"].includes(e.status) && e.createdMs >= a && e.createdMs < b && inScope(e.division)
    )
    .forEach((e) => {
      spent[e.category] = (spent[e.category] || 0) + Number(e.amount || 0);
    });
  const budgets = Object.entries(plan)
    .filter(([, v]) => v > 0)
    .map(([category, budget]) => ({ category, budget, spent: spent[category] || 0 }))
    .sort((x, y) => y.spent / y.budget - x.spent / x.budget)
    .slice(0, 6);

  const periodLabel = preset === "month" ? label(month) : `${label(period.from)} to ${label(period.to)}`;
  return (
    <FinanceOverview
      data={data}
      preset={preset}
      division={division}
      divisions={options}
      periodLabel={periodLabel}
      txns={txns}
      budgets={budgets}
      budgetMonth={month}
      canManageBudgets={can(me, "finance:budgets_manage")}
    />
  );
}
