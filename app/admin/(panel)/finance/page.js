import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { financeAccess, financeView, loadFinanceOverview, loadStatement } from "@/lib/finance-page";
import FinanceOverview from "@/components/admin/finance/FinanceOverview";
import FinanceTabs from "@/components/admin/finance/FinanceTabs";
import Statements from "@/components/admin/finance/Statements";

export const dynamic = "force-dynamic";
export const metadata = { title: "Finance" };

/** One Finance page: the overview first, then the statements as tabs (one place for money, not two). */
export default async function Finance({ searchParams }) {
  const me = await requireStaff(null);
  const access = await financeAccess(me);
  if (!access) redirect("/admin");
  if (!access.canOverview) redirect("/admin?denied=1");
  const q = (await searchParams) || {};
  const view = financeView(access, q.view);
  let body;
  if (view === "overview") {
    const o = await loadFinanceOverview(me, q);
    if (o.denied) redirect("/admin?denied=1");
    body = <FinanceOverview {...o} />;
  } else {
    body = <Statements s={await loadStatement(me, q, view)} />;
  }
  return (
    <div className="space-y-5">
      <div className="space-y-4 print:hidden">
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">Finance</h1>
        <FinanceTabs tabs={access.tabs} current={view} />
      </div>
      {body}
    </div>
  );
}
