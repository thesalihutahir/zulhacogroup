import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadLedger } from "@/lib/finance-desks";
import LedgerView from "@/components/admin/finance/LedgerView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ledger" };
export default async function Ledger() {
  const staff = await requireStaff("finance:ledger_view");
  const v = await loadLedger(staff);
  if (!v) redirect("/admin");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.25rem] !font-semibold !tracking-[-0.02em]">Ledger</h1>
        <p className="text-muted">
          Every invoice, payment, expense and donation is posted here automatically, with a balanced double entry.
        </p>
      </div>
      <LedgerView {...v} />
    </div>
  );
}
