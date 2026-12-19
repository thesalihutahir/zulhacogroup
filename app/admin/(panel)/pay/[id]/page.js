import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { verifyUrl, shortCode } from "@/lib/verify";
import { fmtDate, naira } from "@/lib/format";
import DocumentLayout, { DocTable, DocTotals } from "@/components/docs/DocumentLayout";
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
  const c = p.calc;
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
        division={p.division}
        title="Payslip"
        file={`Payslip_${p.name}_${p.label}`}
        subtitle={p.label}
        panel={[
          ["Pay date", p.paidAt ? fmtDate(p.paidAt).split(",")[0] : "Pending"],
          ["Status", p.status === "paid" ? "Paid" : "Approved"],
          [
            "Charged to",
            p.division === "group" || !p.division
              ? "Head office"
              : p.division.charAt(0).toUpperCase() + p.division.slice(1),
          ],
        ]}
        to={{ label: "Employee", lines: [p.name] }}
        boxes={[
          ["Gross pay", naira(k(c.gross))],
          ["Net pay", naira(k(c.net))],
        ]}
        qr={{
          url: verifyUrl("p", p.id),
          caption: "Scan to check this payslip is genuine (amounts are not shown)",
          code: shortCode("p", p.id).split(" · ")[1],
        }}
        columns={["Earnings", "Amount"]}
        rows={earnings.map(([l, v]) => [l, naira(v)])}
        totals={[["Gross pay", k(c.gross), true]]}
        thanks="Private and confidential"
        terms="Keep this payslip for your records. Speak to Finance if anything looks wrong."
      >
        <DocTable columns={["Deductions", "Amount"]} rows={c.deductions.map((x) => [x.label, naira(k(x.amount))])} />
        <DocTotals totals={[["Net pay", k(c.net), true]]} />
      </DocumentLayout>
    </div>
  );
}
