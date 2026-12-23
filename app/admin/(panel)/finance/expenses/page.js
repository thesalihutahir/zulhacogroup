import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadExpenses } from "@/lib/finance-desks";
import ExpensesView from "@/components/admin/finance/ExpensesView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Expenses" };
export default async function Expenses() {
  const staff = await requireStaff("finance:expenses_submit");
  const v = await loadExpenses(staff);
  if (!v) redirect("/admin");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">Expenses</h1>
        <p className="text-muted">Request spending, get it approved, and record when it is paid.</p>
      </div>
      <ExpensesView {...v} />
    </div>
  );
}
