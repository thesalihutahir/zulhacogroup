import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadLedger } from "@/lib/finance-desks";
import LedgerView from "@/components/admin/finance/LedgerView";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "Full ledger" };
export default async function Ledger() {
  const staff = await requireStaff("finance:ledger_view");
  const v = await loadLedger(staff);
  if (!v) redirect("/admin");
  return (
    <div className="space-y-5">
      <PageHead title="Full ledger" sub="Both sides of every payment, bill and expense, written here by itself." />
      <LedgerView {...v} />
    </div>
  );
}
