import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadExpenses } from "@/lib/finance-desks";
import ExpensesView from "@/components/admin/finance/ExpensesView";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "Expenses" };
export default async function Expenses({ searchParams }) {
  const staff = await requireStaff("finance:expenses_submit");
  const v = await loadExpenses(staff);
  if (!v) redirect("/admin");
  return (
    <div className="space-y-5">
      <PageHead title="Expenses" sub="Ask to spend, get it approved, then record the payment." />
      <ExpensesView {...v} startNew={(await searchParams)?.new === "1"} />
    </div>
  );
}
