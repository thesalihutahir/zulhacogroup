import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { fromLines } from "@/lib/doc-parts";
import { fmtDate, naira } from "@/lib/format";
import DocumentLayout from "@/components/docs/DocumentLayout";
import PrintButton from "@/components/docs/PrintButton";
import { Icon } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payslip" };
const k = (m) => m / 100;
export default async function Payslip({ params }) {
  const staff = await requireStaff();
  const d = await db()
    .collection("payslips")
    .doc((await params).id)
    .get();
  if (!d.exists) notFound();
  const p = snap(d);
  if (p.uid !== staff.uid && !can(staff, "payroll:view_all")) redirect("/admin?denied=1");
  const settings = await getSettings(),
    c = p.calc;
  const earnings = [
    ["Basic pay", k(c.basic)],
    ...(p.allowances || []).map((a) => [a.label, a.amount]),
    ...(p.adjustments || []).filter((a) => a.kind === "earning").map((a) => [a.label, a.amount]),
  ];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={p.uid === staff.uid ? "/admin/me/pay" : `/admin/payroll/${p.runId}`}
          className="inline-flex items-center gap-1 text-sm no-underline"
        >
          <Icon name="left" size={14} />
          Back
        </Link>
        <PrintButton />
      </div>
      <DocumentLayout
        title="Payslip"
        number={p.label}
        from={fromLines(settings)}
        to={{ label: "Employee", lines: [p.name] }}
        meta={[
          ["Pay period", p.label],
          ["Status", p.status === "paid" ? "Paid" : "Approved"],
          ["Paid on", p.paidAt ? fmtDate(p.paidAt).split(",")[0] : "Pending"],
          ["Charged to", p.division === "group" ? "Head office" : p.division],
        ]}
        columns={["Earnings", "Amount"]}
        rows={earnings.map(([l, v]) => [l, naira(v)])}
        totals={[["Gross pay", k(c.gross), true]]}
      >
        <table className="mt-6 w-full text-sm">
          <thead>
            <tr className="border-b-2 border-[#0C1D32]/70 text-left text-xs uppercase tracking-widest">
              <th className="py-2 font-normal">Deductions</th>
              <th className="py-2 text-right font-normal">Amount</th>
            </tr>
          </thead>
          <tbody>
            {c.deductions.length ? (
              c.deductions.map((x, i) => (
                <tr key={i} className="border-b border-[#0C1D32]/15">
                  <td className="py-2.5">{x.label}</td>
                  <td className="py-2.5 text-right">{naira(k(x.amount))}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="py-2.5" colSpan={2}>
                  None
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <div className="ml-auto mt-4 flex w-full max-w-xs justify-between gap-6 border-t-2 border-[#0C1D32]/70 pt-2 text-lg">
          <span>Net pay</span>
          <span>{naira(k(c.net))}</span>
        </div>
      </DocumentLayout>
    </div>
  );
}
