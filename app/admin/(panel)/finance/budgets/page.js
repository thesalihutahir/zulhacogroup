import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadBudgets } from "@/lib/finance-desks";
import BudgetsView from "@/components/admin/finance/BudgetsView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Budgets" };
export default async function Budgets({ searchParams }) {
  const staff = await requireStaff("finance:budgets_manage");
  const v = await loadBudgets(staff, (await searchParams)?.month);
  if (!v) redirect("/admin");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">Budgets</h1>
        <p className="text-muted">Plan spending by category, then watch approved and paid expenses against it.</p>
      </div>
      <BudgetsView {...v} />
    </div>
  );
}
