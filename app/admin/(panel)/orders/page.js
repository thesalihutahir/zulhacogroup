import Link from "next/link";
import { requireStaff } from "@/lib/session";
import { listOrders } from "@/lib/queries";
import { ORDER_STATUS } from "@/lib/constants";
import { fmtDate, naira } from "@/lib/format";
import { Badge } from "@/components/ui";

export const metadata = { title: "Orders" };
export default async function Orders({ searchParams }) {
  const staff = await requireStaff("orders:read");
  const q = await searchParams;
  const all = await listOrders(staff);
  const rows = all.filter((o) => (q?.all ? true : !["completed", "cancelled"].includes(o.status)));
  return (
    <div className="space-y-4"><div className="flex items-center justify-between"><h1 className="!text-3xl">Orders</h1><Link className="underline text-sm" href={q?.all ? "/admin/orders" : "/admin/orders?all=1"}>{q?.all ? "Show active only" : "Show completed too"}</Link></div>
      <div className="card overflow-x-auto"><table className="table"><thead><tr><th>Ref</th><th>Customer</th><th>Division</th><th>Status</th><th>Total</th><th>Paid</th><th>Due</th></tr></thead>
        <tbody>{rows.map((o) => <tr key={o.id}><td><Link className="underline" href={`/admin/orders/${o.id}`}>{o.ref}</Link></td><td>{o.customer?.name}</td><td>{o.divisionLabel}</td><td><Badge>{ORDER_STATUS[o.status]}</Badge></td><td>{naira(o.total)}</td><td>{naira(o.paid)}</td><td>{o.dueDate || "–"}</td></tr>)}</tbody></table>{!rows.length && <p className="p-3 text-slate">No orders.</p>}</div></div>
  );
}
