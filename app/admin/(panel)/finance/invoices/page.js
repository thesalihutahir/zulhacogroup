import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadInvoices, loadOwed } from "@/lib/invoices-page";
import { naira } from "@/lib/format";
import InvoicesView from "@/components/admin/finance/InvoicesView";
import { Hero } from "@/components/admin/money/Hero";
import { EmptyState } from "@/components/ui/core";
import { Item, Items } from "@/components/ui/rows";
import { PaperMenu } from "@/components/docs/PaperButtons";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owed to us" };

/** Owed to us (approved 27 Dec 2026): who owes and how much. ?view=all is the list of every invoice. */
export default async function Owed({ searchParams }) {
  const sp = (await searchParams) || {},
    staff = await requireStaff("invoices:view");
  if (sp.view === "all") {
    const v = await loadInvoices(staff);
    if (!v) redirect("/admin");
    return (
      <div className="space-y-5">
        <PageHead title="Every invoice" back="/admin/finance/invoices" />
        <InvoicesView rows={v.rows} find={String(sp.q || "")} />
      </div>
    );
  }
  const d = await loadOwed(staff);
  if (!d) redirect("/admin");
  const n = d.rows.length;
  return (
    <div>
      <PageHead
        title="Owed to us"
        back="/admin/money"
        action={
          n > 0 && <PaperMenu href="/api/papers/list/owed" title="Owed to us" className="!border-card !bg-card" />
        }
      />
      <div className="max-w-3xl">
        <Hero label={n === 1 ? "1 customer owes" : `${n} customers owe`} value={d.total} />
        {n ? (
          <Items label="Customers who owe">
            {d.rows.map((r) => (
              <Item
                key={r.id}
                href={r.href}
                icon="user"
                title={r.name}
                sub={r.late ? `${r.sub}, past the date to pay` : r.sub}
                value={naira(r.owed)}
              />
            ))}
          </Items>
        ) : (
          <EmptyState icon="success" title="Nobody owes us">
            Everyone has paid for what they ordered.
          </EmptyState>
        )}
        <Items label="More" className="mt-6">
          <Item
            href="/admin/finance/invoices?view=all"
            icon="folder"
            title="Every invoice"
            sub="Paid and unpaid, with receipts"
          />
        </Items>
      </div>
    </div>
  );
}
