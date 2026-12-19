import { redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { fmtDate } from "@/lib/format";
import MyPay from "@/components/admin/payroll/MyPay";

export const dynamic = "force-dynamic";
export const metadata = { title: "My pay" };
export default async function MyPayPage() {
  const me = await requireStaff();
  if (!moduleOn(await getSettings(), "payroll")) redirect("/admin");
  const slips = (await db().collection("payslips").where("uid", "==", me.uid).limit(200).get()).docs
    .map(snap)
    .sort((a, b) => b.month.localeCompare(a.month) || String(b.label).localeCompare(String(a.label)))
    .map((s) => ({
      id: s.id,
      label: s.label,
      month: s.month,
      status: s.status,
      gross: s.calc.gross,
      deductions: s.calc.totalDeductions,
      net: s.calc.net,
      paidOn: s.paidAt ? fmtDate(s.paidAt).split(",")[0] : "",
    }));
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">My pay</h1>
        <p className="text-muted">
          Your payslips and payment history. Only you and authorised payroll staff can see this.
        </p>
      </div>
      <MyPay slips={slips} name={me.name || "staff"} />
    </div>
  );
}
