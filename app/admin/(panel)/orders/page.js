import { requireStaff } from "@/lib/session";
import { listOrders } from "@/lib/queries";
import { divisions } from "@/lib/content";
import OrdersView from "@/components/admin/OrdersView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Orders" };
export default async function Orders({ searchParams }) {
  const staff = await requireStaff("orders:view");
  const q = await searchParams;
  const all = await listOrders(staff);
  const rows = all.map((o) => ({
    id: o.id,
    ref: o.ref,
    name: o.customer?.name || "",
    division: o.division,
    divisionLabel: o.divisionLabel,
    status: o.status,
    total: o.total,
    paid: o.paid,
    dueDate: o.dueDate || "",
  }));
  return (
    <div className="space-y-5">
      <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Orders</h1>
      <OrdersView
        rows={rows}
        divisions={divisions.map((d) => ({ slug: d.slug, name: d.name }))}
        initial={{ division: q?.division }}
      />
    </div>
  );
}
