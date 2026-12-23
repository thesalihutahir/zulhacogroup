import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadInvoices } from "@/lib/invoices-page";
import InvoicesView from "@/components/admin/finance/InvoicesView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Invoices" };
export default async function Invoices({ searchParams }) {
  const sp = await searchParams;
  const staff = await requireStaff("invoices:view");
  const v = await loadInvoices(staff);
  if (!v) redirect("/admin");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">Invoices</h1>
        <p className="text-muted">Everything you have billed, and what is still owed.</p>
      </div>
      <InvoicesView rows={v.rows} start={sp?.view === "debtors" ? "debtors" : "open"} />
    </div>
  );
}
