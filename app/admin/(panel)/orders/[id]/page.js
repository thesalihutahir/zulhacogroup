import Link from "next/link";
import { notFound } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { ORDER_STATUS } from "@/lib/constants";
import { fmtDate, naira } from "@/lib/format";
import { OrderActions } from "@/components/AdminForms";
import { Badge } from "@/components/ui";

export const metadata = { title: "Order" };
export default async function OrderPage({ params }) {
  const staff = await requireStaff("orders:read");
  const { id } = await params;
  const d = await db().collection("orders").doc(id).get();
  const o = snap(d);
  if (!o || !can(staff, "orders:read", o.division)) notFound();
  const ps = await db().collection("payments").where("orderId", "==", id).get();
  const pays = ps.docs.map(snap).sort((a, b) => b.at - a.at);
  const canWrite = can(staff, "orders:write", o.division);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><Link href="/admin/orders" className="text-sm underline">← Orders</Link><h1 className="!text-3xl">{o.ref}</h1><p className="text-slate">{o.divisionLabel} · {o.customer?.name} · {o.customer?.phone}</p></div><div className="flex items-center gap-2"><Badge>{ORDER_STATUS[o.status]}</Badge><Link className="btn btn-sm" href={`/admin/requests/${o.requestId}`}>Open request</Link></div></div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <div className="card"><h3 className="mb-2">Money</h3><p>Total {naira(o.total)} · Paid {naira(o.paid)} · <strong>Balance {naira(o.total - o.paid)}</strong></p>
            {pays.length > 0 && <ul className="mt-3 space-y-1 text-sm">{pays.map((p) => <li key={p.id}>{fmtDate(p.at)} · {naira(p.amount)} · {p.method}{p.reference ? ` · ${p.reference}` : ""} <span className="text-slate">({p.recordedBy})</span></li>)}</ul>}</div>
          <div className="card"><h3 className="mb-2">History</h3><ul className="space-y-1 text-sm">{[...(o.history || [])].reverse().map((h, i) => <li key={i}><span className="text-slate">{fmtDate(h.at)} · {h.by}</span> {h.to ? `→ ${ORDER_STATUS[h.to] || h.to}` : ""} {h.note}</li>)}</ul></div>
        </div>
        {canWrite && <OrderActions order={{ id, division: o.division, status: o.status, dueDate: o.dueDate, delivery: o.delivery }} canPay={can(staff, "payments:record")} />}
      </div>
    </div>
  );
}
