import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadAddExpense } from "@/lib/finance-desks";
import ExpenseForm from "@/components/admin/money/ExpenseForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add an expense" };
export default async function NewExpense() {
  const v = await loadAddExpense(await requireStaff("finance:expenses_submit"));
  if (!v) redirect("/admin");
  return <ExpenseForm {...v} />;
}
