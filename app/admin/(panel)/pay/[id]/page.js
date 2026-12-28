import Link from "@/components/ui/Link";
import { notFound, redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadPayslip } from "@/lib/doc-pages";
import DocumentLayout, { DocTable, DocTotals } from "@/components/docs/DocumentLayout";
import PrintButton from "@/components/docs/PrintButton";
import { Icon } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payslip" };
export default async function Payslip({ params }) {
  const staff = await requireStaff();
  const v = await loadPayslip(staff, (await params).id);
  if (v.missing) notFound();
  if (v.denied) redirect("/admin?denied=1");
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={v.back} className="inline-flex items-center gap-1 text-sm no-underline">
          <Icon name="left" size={14} />
          Back
        </Link>
        <PrintButton />
      </div>
      <DocumentLayout {...v.doc}>
        <DocTable columns={["Deductions", "Amount"]} rows={v.deductions} />
        <DocTotals totals={[["Net pay", v.net, true]]} />
      </DocumentLayout>
    </div>
  );
}
