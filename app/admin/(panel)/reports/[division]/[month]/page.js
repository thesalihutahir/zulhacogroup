import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadReport } from "@/lib/reports-page";
import ReportActions from "@/components/admin/ReportActions";
import { Badge, Icon } from "@/components/ui/core";
import { DocSheet, DocCard, DocTable } from "@/components/docs/DocumentLayout";

export const dynamic = "force-dynamic";
export const metadata = { title: "Division report" };
export default async function Report({ params }) {
  const { division, month } = await params;
  const r = await loadReport(await requireStaff("reports:view_division"), division, month);
  if (r?.notFound) notFound();
  if (r?.denied) redirect("/admin?denied=1");
  if (!r) redirect("/admin");
  return (
    <div data-world={division} className="space-y-5">
      <div className="print:hidden">
        <Link href="/admin/reports" className="mb-2 inline-flex items-center gap-1 text-sm no-underline print:hidden">
          <Icon name="left" size={14} />
          All reports
        </Link>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">{r.title}</h1>
        <p className="flex items-center gap-2 text-muted">
          <Badge tone={r.statusTone} dot>
            {r.statusLabel}
          </Badge>
          {r.note}
        </p>
      </div>
      <DocSheet {...r.sheet}>
        <DocTable columns={r.table.columns} rows={r.table.rows} />
        {r.comment && (
          <DocCard label="Division comment">
            <p className="whitespace-pre-wrap">{r.comment}</p>
          </DocCard>
        )}
        {r.reviewComment && (
          <DocCard label="Review">
            <p className="whitespace-pre-wrap">{r.reviewComment}</p>
          </DocCard>
        )}
      </DocSheet>
      <ReportActions
        division={division}
        month={month}
        status={r.status}
        comment={r.comment}
        reviewComment={r.reviewComment}
        canSubmit={r.canSubmit}
        canReview={r.canReview}
      />
    </div>
  );
}
