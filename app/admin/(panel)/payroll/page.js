import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadPayroll } from "@/lib/payroll-page";
import PayrollHome from "@/components/admin/payroll/PayrollHome";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payroll" };
export default async function Payroll() {
  const v = await loadPayroll(await requireStaff());
  if (v.off) redirect("/admin");
  if (v.denied) redirect("/admin?denied=1");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">Payroll</h1>
        <p className="text-muted">Prepare, approve and pay salaries. Every step is recorded.</p>
      </div>
      <PayrollHome {...v} />
    </div>
  );
}
