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
    <div>
      <PayrollHome {...v} />
    </div>
  );
}
