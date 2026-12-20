import { db, snap } from "@/lib/firebase-admin";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions, getDivision } from "@/lib/content";
import { divisionMonthStats } from "@/lib/dash";
import { METRICS, fmtMetric, lastMonths, monthLabel } from "@/lib/kpis";
import { progress } from "@/lib/core/metrics.js";
import { siteUrl } from "@/lib/api";

const TONE = { draft: "neutral", submitted: "warning", reviewed: "success" };
const statusWord = (r) =>
  r?.status === "reviewed" ? "Reviewed" : r?.status === "submitted" ? "Submitted" : r ? "Draft" : "Not started";

/** Monthly reports list: the last six months for each division this person may see. null when the module is off. */
export async function loadReports(staff) {
  if (!moduleOn(await getSettings(), "reports")) return null;
  const vis = visibleDivisions(staff, "reports:view_division");
  const mine = divisions.filter((d) => !vis || vis.includes(d.slug)),
    months = lastMonths(6);
  const docs = (await db().collection("reports").limit(200).get()).docs.map(snap),
    by = Object.fromEntries(docs.map((r) => [`${r.division}-${r.month}`, r]));
  return mine.map((d) => ({
    slug: d.slug,
    name: d.name,
    months: months.map((m) => {
      const r = by[`${d.slug}-${m}`];
      return { month: m, label: monthLabel(m), status: statusWord(r), tone: TONE[r?.status] || "neutral" };
    }),
  }));
}

/** One division's monthly report. { notFound } / { denied } / null (module off), else the page's data:
 *  the document sheet's props, the measures table and what the actions need. */
export async function loadReport(staff, division, month) {
  const d = getDivision(division);
  if (!d || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { notFound: true };
  if (!can(staff, "reports:view_division", division)) return { denied: true };
  if (!moduleOn(await getSettings(), "reports")) return null;
  const [rd, td] = await Promise.all([
    db().collection("reports").doc(`${division}-${month}`).get(),
    db().collection("targets").doc(`${division}-${month}`).get(),
  ]);
  const r = rd.exists ? snap(rd) : null,
    targets = td.exists ? snap(td).metrics : {};
  const frozen = !!(r && ["submitted", "reviewed"].includes(r.status) && r.stats);
  const stats = frozen ? r.stats : await divisionMonthStats(division, month);
  const word = r?.status === "reviewed" ? "Reviewed" : r?.status === "submitted" ? "Submitted" : "Draft";
  return {
    division,
    month,
    title: `${d.name}: ${monthLabel(month)}`,
    status: r?.status || null,
    statusLabel: r?.status || "Not started",
    statusTone: r?.status === "reviewed" ? "success" : r?.status === "submitted" ? "warning" : "neutral",
    note: frozen ? "Numbers are frozen as submitted." : "Numbers are live until the report is submitted.",
    sheet: {
      division,
      title: "Monthly report",
      type: "report",
      subtitle: `${monthLabel(month)} · ${word === "Draft" ? "Draft, numbers live" : word}`,
      panel: [
        ["Division", d.name],
        ["Month", monthLabel(month)],
        ["Status", word],
        ["Numbers", frozen ? "Frozen as submitted" : "Live"],
      ],
      to: { label: "For", lines: ["CEO", "Directors"] },
      boxes: METRICS.slice(0, 2).map((m) => [m.label, fmtMetric(m, stats[m.key])]),
      qr: {
        url: `${siteUrl()}/admin/reports/${division}/${month}`,
        caption: "Scan to open this report (staff sign-in)",
      },
      thanks: "Division monthly report",
      terms: "For internal use. Numbers stay live until the division submits the report.",
    },
    table: {
      columns: ["Measure", "Result", "Target", "Progress"],
      rows: METRICS.map((m) => {
        const t = targets?.[m.key],
          pr = progress(stats[m.key], t, m.lowerIsBetter);
        return [
          m.label,
          fmtMetric(m, stats[m.key]),
          t !== undefined && t !== null ? fmtMetric(m, t) : "No target",
          pr !== null ? `${pr}%` : "–",
        ];
      }),
    },
    comment: r?.comment || "",
    reviewComment: r?.reviewComment || "",
    canSubmit: can(staff, "reports:submit", division),
    canReview: can(staff, "reports:review"),
  };
}
