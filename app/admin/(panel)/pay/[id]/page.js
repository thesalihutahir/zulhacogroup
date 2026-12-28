import Link from "@/components/ui/Link";
import { notFound, redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadPayslip } from "@/lib/doc-pages";
import DocumentLayout, { DocTable, DocTotals } from "@/components/docs/DocumentLayout";
import PaperButtons from "@/components/docs/PaperButtons";
import { Icon } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payslip" };
export default async function Payslip({ params }) {
  const staff = await requireStaff();
  const { id } = await params,
    v = await loadPayslip(staff, id);
  if (v.missing) notFound();
  if (v.denied) redirect("/admin?denied=1");
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={v.back} className="inline-flex items-center gap-1 text-sm no-underline">
          <Icon name="left" size={14} />
          Back
        </Link>
        <PaperButtons href={`/api/papers/payslip/${encodeURIComponent(id)}`} />
      </div>
      <DocumentLayout {...v.doc}>
        <DocTable columns={["Deductions", "Amount"]} rows={v.deductions} />
        <DocTotals totals={[["Net pay", v.net, true]]} />
      </DocumentLayout>
    </div>
  );
}
