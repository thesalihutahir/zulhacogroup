import { db, snap } from "@/lib/firebase-admin";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions } from "@/lib/content";
import { divisionMonthStats } from "@/lib/dash";
import { currentMonth, progress } from "@/lib/core/metrics.js";
import { lastMonths, monthLabel, METRICS, targetRows } from "@/lib/kpis";

/** The Targets page for the website and the app. null when the module is off.
 *  Each card carries its raw actuals and targets plus the rows ready to show. */
export async function loadTargets(staff, monthParam) {
  if (!moduleOn(await getSettings(), "targets")) return null;
  const month = /^\d{4}-\d{2}$/.test(monthParam || "") ? monthParam : currentMonth();
  const vis = visibleDivisions(staff, "reports:view_division");
  const mine = divisions.filter((d) => !vis || vis.includes(d.slug));
  const cards = await Promise.all(
    mine.map(async (d) => {
      const [actuals, t] = await Promise.all([
        divisionMonthStats(d.slug, month),
        db().collection("targets").doc(`${d.slug}-${month}`).get(),
      ]);
      const card = { slug: d.slug, name: d.name, actuals, targets: t.exists ? snap(t).metrics : {} };
      return { ...card, rows: targetRows(card, progress) };
    })
  );
  const months = [...new Set([month, ...lastMonths(6)])]
    .sort()
    .reverse()
    .map((m) => ({ value: m, label: monthLabel(m) }));
  return {
    month,
    months,
    cards,
    canManage: can(staff, "reports:manage_targets"),
    metrics: METRICS.map(({ key, label }) => ({ key, label })),
  };
}
