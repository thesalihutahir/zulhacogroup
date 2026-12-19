import { redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions } from "@/lib/content";
import { currentMonth, monthBounds } from "@/lib/core/metrics.js";
import { lastMonths, monthLabel } from "@/lib/kpis";
import BudgetsView from "@/components/admin/finance/BudgetsView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Budgets" };
export default async function Budgets({ searchParams }) {
  const staff = await requireStaff("finance:budgets_manage");
  if (!moduleOn(await getSettings(), "expenses")) redirect("/admin");
  const q = await searchParams,
    month = /^\d{4}-\d{2}$/.test(q?.month || "") ? q.month : currentMonth(),
    [a, b] = monthBounds(month);
  const [bs, es] = await Promise.all([
    db().collection("budgets").where("month", "==", month).get(),
    db().collection("expenses").orderBy("createdAt", "desc").limit(1000).get(),
  ]);
  const budgets = Object.fromEntries(bs.docs.map(snap).map((x) => [x.division, x.lines || {}]));
  const spent = {};
  es.docs
    .map(snap)
    .filter((e) => ["approved", "paid"].includes(e.status) && e.createdMs >= a && e.createdMs < b)
    .forEach((e) => {
      (spent[e.division] ||= {})[e.category] = ((spent[e.division] || {})[e.category] || 0) + e.amount;
    });
  const cards = [
    ...divisions.map((d) => ({ slug: d.slug, name: d.name })),
    { slug: "group", name: "Group (head office)" },
  ].map((d) => ({ ...d, lines: budgets[d.slug] || {}, spent: spent[d.slug] || {} }));
  const months = [...new Set([month, ...lastMonths(6)])]
    .sort()
    .reverse()
    .map((m) => ({ value: m, label: monthLabel(m) }));
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Budgets</h1>
        <p className="text-muted">Plan spending by category, then watch approved and paid expenses against it.</p>
      </div>
      <BudgetsView cards={cards} month={month} months={months} canManage={can(staff, "finance:budgets_manage")} />
    </div>
  );
}
