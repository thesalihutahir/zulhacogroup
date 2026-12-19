import { redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { outstandingMinor } from "@/lib/core/invoice.js";
import InvoicesView from "@/components/admin/finance/InvoicesView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Invoices" };
export default async function Invoices() {
  const staff = await requireStaff("invoices:view");
  if (!moduleOn(await getSettings(), "finance")) redirect("/admin");
  const vis = visibleDivisions(staff, "invoices:view");
  const rows = (await db().collection("invoices").orderBy("createdAt", "desc").limit(500).get()).docs
    .map(snap)
    .filter((i) => !vis || vis.includes(i.division))
    .map((i) => ({
      id: i.id,
      number: i.number,
      ref: i.ref,
      customer: i.customer?.name || "",
      divisionLabel: i.divisionLabel,
      total: i.total,
      owed: outstandingMinor(i) / 100,
      dueDate: i.dueDate || "",
      status: i.status,
    }));
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Invoices</h1>
        <p className="text-muted">Everything you have billed, and what is still owed.</p>
      </div>
      <InvoicesView rows={rows} />
    </div>
  );
}
