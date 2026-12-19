import { redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions } from "@/lib/content";
import { divisionMonthStats } from "@/lib/dash";
import { currentMonth } from "@/lib/core/metrics.js";
import { lastMonths, monthLabel } from "@/lib/kpis";
import TargetsView from "@/components/admin/TargetsView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Targets" };
export default async function Targets({ searchParams }) {
  const staff = await requireStaff("reports:view_division");
  if (!moduleOn(await getSettings(), "targets")) redirect("/admin");
  const q = await searchParams,
    month = /^\d{4}-\d{2}$/.test(q?.month || "") ? q.month : currentMonth();
  const vis = visibleDivisions(staff, "reports:view_division");
  const mine = divisions.filter((d) => !vis || vis.includes(d.slug));
  const cards = await Promise.all(
    mine.map(async (d) => {
      const [actuals, t] = await Promise.all([
        divisionMonthStats(d.slug, month),
        db().collection("targets").doc(`${d.slug}-${month}`).get(),
      ]);
      return { slug: d.slug, name: d.name, actuals, targets: t.exists ? snap(t).metrics : {} };
    })
  );
  const months = [...new Set([month, ...lastMonths(6)])]
    .sort()
    .reverse()
    .map((m) => ({ value: m, label: monthLabel(m) }));
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Targets</h1>
        <p className="text-muted">Monthly goals for each division, against what was actually achieved.</p>
      </div>
      <TargetsView cards={cards} month={month} months={months} canManage={can(staff, "reports:manage_targets")} />
    </div>
  );
}
