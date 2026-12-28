import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadAccount } from "@/lib/money-page";
import PageHead from "@/components/shell/PageHead";
import { EmptyState } from "@/components/ui/core";
import { Head, Item, Items } from "@/components/ui/rows";
import { Hero } from "@/components/admin/money/Hero";

export const dynamic = "force-dynamic";
export const metadata = { title: "Bank account" };

/** One bank account (approved 27 Dec 2026): its balance in our books, and what went in and out of it. */
export default async function Account({ params }) {
  const { id } = await params,
    staff = await requireStaff();
  const d = await loadAccount(staff, id);
  if (!d) redirect("/admin/money");
  return (
    <div>
      <PageHead title={d.name} sub={d.sub} back="/admin/money/where" />
      <div className="max-w-3xl">
        <Hero
          label="Balance in our books"
          value={d.balance}
          action={d.match ? { href: d.match, label: "Match with the bank" } : null}
        >
          {d.note}
        </Hero>
        <Head title="Money in and out" />
        {d.rows.length ? (
          <Items label="Money in and out">
            {d.rows.map((r) => (
              <Item key={r.id} icon={r.icon} title={r.name} sub={r.when} value={r.text} />
            ))}
          </Items>
        ) : (
          <EmptyState icon="bank" title="Nothing yet">
            Money that goes through this account shows here.
          </EmptyState>
        )}
        {d.more && <p className="mt-3 px-2 text-sm text-muted">These are the latest. Transactions has the rest.</p>}
      </div>
    </div>
  );
}
