import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadTotals } from "@/lib/money-page";
import { naira } from "@/lib/format";
import PageHead from "@/components/shell/PageHead";
import { Icon } from "@/components/ui/core";
import { Item, Items } from "@/components/ui/rows";

export const dynamic = "force-dynamic";
export const metadata = { title: "Where the money is" };

export default async function Where() {
  const staff = await requireStaff();
  const totals = await loadTotals(staff);
  if (!totals) redirect("/admin?denied=1");
  return (
    <div>
      <PageHead title="Where the money is" sub={`Total ${naira(totals.total)}`} back="/admin/money" />
      <div className="max-w-3xl">
        <Items label="Accounts and cash">
          {totals.places.map((p) => (
            <Item key={p.id} href={p.href} icon={p.icon} title={p.name} sub={p.note} value={naira(p.amount)} />
          ))}
        </Items>
        <p className="mt-3 flex gap-2.5 px-2 text-[13.5px] leading-snug text-muted">
          <Icon name="info" size={18} className="mt-px" />
          These are the amounts in our books. Match them with the bank statement and count the cash box to be sure they
          are right.
        </p>
      </div>
    </div>
  );
}
