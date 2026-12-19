import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { getDivision } from "@/lib/content";
import { divisionMonthStats } from "@/lib/dash";
import { METRICS, fmtMetric, monthLabel } from "@/lib/kpis";
import { progress } from "@/lib/core/metrics.js";
import ReportActions from "@/components/admin/ReportActions";
import { Badge, Icon } from "@/components/ui/core";
import { DocSheet, DocCard, DocTable } from "@/components/docs/DocumentLayout";
import { siteUrl } from "@/lib/api";

export const dynamic = "force-dynamic";
export const metadata = { title: "Division report" };
export default async function Report({ params }) {
  const { division, month } = await params;
  const d = getDivision(division);
  if (!d || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) notFound();
  const staff = await requireStaff("reports:view_division");
  if (!can(staff, "reports:view_division", division)) redirect("/admin?denied=1");
  if (!moduleOn(await getSettings(), "reports")) redirect("/admin");
  const [rd, td] = await Promise.all([
    db().collection("reports").doc(`${division}-${month}`).get(),
    db().collection("targets").doc(`${division}-${month}`).get(),
  ]);
  const r = rd.exists ? snap(rd) : null,
    targets = td.exists ? snap(td).metrics : {};
  const frozen = r && ["submitted", "reviewed"].includes(r.status) && r.stats;
  const stats = frozen ? r.stats : await divisionMonthStats(division, month);
  return (
    <div data-world={division} className="space-y-5">
      <div className="print:hidden">
        <Link href="/admin/reports" className="mb-2 inline-flex items-center gap-1 text-sm no-underline print:hidden">
          <Icon name="left" size={14} />
          All reports
        </Link>
        <h1 className="!text-[1.25rem] !font-semibold !tracking-[-0.02em]">
          {d.name}: {monthLabel(month)}
        </h1>
        <p className="flex items-center gap-2 text-muted">
          <Badge tone={r?.status === "reviewed" ? "success" : r?.status === "submitted" ? "warning" : "neutral"} dot>
            {r?.status || "Not started"}
          </Badge>
          {frozen ? "Numbers are frozen as submitted." : "Numbers are live until the report is submitted."}
        </p>
      </div>
      <DocSheet
        division={division}
        title="Monthly report"
        type="report"
        subtitle={`${monthLabel(month)} · ${
          r?.status === "reviewed" ? "Reviewed" : r?.status === "submitted" ? "Submitted" : "Draft, numbers live"
        }`}
        panel={[
          ["Division", d.name],
          ["Month", monthLabel(month)],
          ["Status", r?.status === "reviewed" ? "Reviewed" : r?.status === "submitted" ? "Submitted" : "Draft"],
          ["Numbers", frozen ? "Frozen as submitted" : "Live"],
        ]}
        to={{ label: "For", lines: ["CEO", "Directors"] }}
        boxes={METRICS.slice(0, 2).map((m) => [m.label, fmtMetric(m, stats[m.key])])}
        qr={{
          url: `${siteUrl()}/admin/reports/${division}/${month}`,
          caption: "Scan to open this report (staff sign-in)",
        }}
        thanks="Division monthly report"
        terms="For internal use. Numbers stay live until the division submits the report."
      >
        <DocTable
          columns={["Measure", "Result", "Target", "Progress"]}
          rows={METRICS.map((m) => {
            const t = targets?.[m.key],
              pr = progress(stats[m.key], t, m.lowerIsBetter);
            return [
              m.label,
              fmtMetric(m, stats[m.key]),
              t !== undefined && t !== null ? fmtMetric(m, t) : "No target",
              pr !== null ? `${pr}%` : "–",
            ];
          })}
        />
        {r?.comment && (
          <DocCard label="Division comment">
            <p className="whitespace-pre-wrap">{r.comment}</p>
          </DocCard>
        )}
        {r?.reviewComment && (
          <DocCard label="Review">
            <p className="whitespace-pre-wrap">{r.reviewComment}</p>
          </DocCard>
        )}
      </DocSheet>
      <ReportActions
        division={division}
        month={month}
        status={r?.status || null}
        comment={r?.comment}
        reviewComment={r?.reviewComment}
        canSubmit={can(staff, "reports:submit", division)}
        canReview={can(staff, "reports:review")}
      />
    </div>
  );
}
