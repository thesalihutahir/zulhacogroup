import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadInvoices } from "@/lib/invoices-page";
import InvoicesView from "@/components/admin/finance/InvoicesView";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "Invoices" };
export default async function Invoices({ searchParams }) {
  const sp = await searchParams;
  const staff = await requireStaff("invoices:view");
  const v = await loadInvoices(staff);
  if (!v) redirect("/admin");
  return (
    <div className="space-y-5">
      <PageHead title="Invoices and owed to us" sub="What you have billed and what is still owed." />
      <InvoicesView rows={v.rows} start={sp?.view === "debtors" ? "debtors" : "open"} />
    </div>
  );
}
