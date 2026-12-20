import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadOrderPage } from "@/lib/order-page";
import { ORDER_STATUS } from "@/lib/constants";
import { fmtDate, naira } from "@/lib/format";
import { OrderActions } from "@/components/admin/forms";
import InvoicePanel from "@/components/admin/finance/InvoicePanel";
import OrderProgress from "@/components/site/OrderProgress";
import { statusTone } from "@/lib/status";
import { Badge, Button } from "@/components/ui/core";

export const metadata = { title: "Order" };
export default async function OrderPage({ params }) {
  const staff = await requireStaff("orders:view");
  const { id } = await params;
  const page = await loadOrderPage(staff, id);
  if (!page) notFound();
  const { o, invoices, pays, canWrite } = page;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/orders" className="text-sm underline">
            ← Orders
          </Link>
          <h1 className="!text-[1.25rem] !font-semibold !tracking-[-0.02em]">{o.ref}</h1>
          <p className="text-slate">
            {o.divisionLabel} · {o.customer?.name} · {o.customer?.phone}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={statusTone("order", o.status)} dot>
            {ORDER_STATUS[o.status]}
          </Badge>
          <Button href={`/admin/requests/${o.requestId}`} size="sm" variant="outline">
            Open request
          </Button>
          <Button href={`/admin/orders/${o.id}/label`} size="sm" variant="outline" icon="qr">
            Job label
          </Button>
        </div>
      </div>
      <div className="rounded-card bg-card p-5 shadow-sm">
        <h3 className="mb-4">Progress</h3>
        <OrderProgress division={o.division} status={o.status} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <div className="rounded-card bg-card p-5 shadow-sm">
            <h3 className="mb-2">Money</h3>
            <p>
              Total {naira(o.total)} · Paid {naira(o.paid)} · <strong>Balance {naira(o.total - o.paid)}</strong>
            </p>
            {pays.length > 0 && (
              <ul className="mt-3 space-y-1 text-sm">
                {pays.map((p) => (
                  <li key={p.id}>
                    {fmtDate(p.at)} · {naira(p.amount)} · {p.method}
                    {p.reference ? ` · ${p.reference}` : ""} <span className="text-slate">({p.recordedBy})</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {page.showInvoices && (
            <InvoicePanel
              order={{ id, ref: o.ref, total: o.total }}
              invoices={invoices}
              canCreate={page.canCreateInvoice}
              canVoid={page.canVoid}
              canPay={page.canPay}
              defaults={page.defaults}
            />
          )}
          <div className="rounded-card bg-card p-5 shadow-sm">
            <h3 className="mb-2">History</h3>
            <ul className="space-y-1 text-sm">
              {[...(o.history || [])].reverse().map((h, i) => (
                <li key={i}>
                  <span className="text-slate">
                    {fmtDate(h.at)} · {h.by}
                  </span>{" "}
                  {h.to ? `Moved to ${ORDER_STATUS[h.to] || h.to}.` : ""} {h.note}
                </li>
              ))}
            </ul>
          </div>
        </div>
        {canWrite && (
          <OrderActions
            order={{ id, division: o.division, status: o.status, dueDate: o.dueDate, delivery: o.delivery }}
            canPay={page.canPay}
          />
        )}
      </div>
    </div>
  );
}
