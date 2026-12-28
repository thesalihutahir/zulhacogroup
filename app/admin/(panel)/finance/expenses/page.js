import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadExpenses } from "@/lib/finance-desks";
import ExpensesView from "@/components/admin/finance/ExpensesView";
import { Button } from "@/components/ui/core";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "Expenses" };
export default async function Expenses({ searchParams }) {
  const staff = await requireStaff("finance:expenses_submit");
  if ((await searchParams)?.new === "1") redirect("/admin/finance/expenses/new");
  const v = await loadExpenses(staff);
  if (!v) redirect("/admin");
  return (
    <div>
      <PageHead
        title="Expenses"
        action={
          <Button href="/admin/finance/expenses/new" icon="plus" size="sm">
            Add expense
          </Button>
        }
      />
      <ExpensesView rows={v.rows} />
    </div>
  );
}
