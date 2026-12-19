import Link from "next/link";
import { notFound } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { ORDER_STATUS } from "@/lib/constants";
import { fmtDate, naira } from "@/lib/format";
import { OrderActions } from "@/components/admin/forms";
import InvoicePanel from "@/components/admin/finance/InvoicePanel";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import OrderProgress from "@/components/site/OrderProgress";
import { statusTone } from "@/lib/status";
import { pricingRules } from "@/lib/core/pricing.js";
import { Badge, Button } from "@/components/ui/core";

/** The deposit to suggest: Settings first, then the pricing rules (70%, or the full amount for small jobs). */
const depositPctFor = (total, settings) => {
  if (settings.depositPercent) return settings.depositPercent;
  const r = pricingRules(settings.pricingRules);
  return Number(total) < r.fullUpfrontUnder ? null : r.depositPct;
};
export const metadata = { title: "Order" };
export default async function OrderPage({ params }) {
  const staff = await requireStaff("orders:view");
  const { id } = await params;
  const d = await db().collection("orders").doc(id).get();
  const o = snap(d);
  if (!o || !can(staff, "orders:view", o.division)) notFound();
  const [ps, is, settings] = await Promise.all([
    db().collection("payments").where("orderId", "==", id).get(),
    db().collection("invoices").where("orderId", "==", id).get(),
    getSettings(),
  ]);
  const invoices = is.docs
    .map(snap)
    .sort((a, b) => a.createdMs - b.createdMs)
    .map((i) => ({
      id: i.id,
      number: i.number,
      kind: i.kind,
      total: i.total,
      paid: i.paid || 0,
      credited: i.credited || 0,
      status: i.status,
      dueDate: i.dueDate || "",
    }));
  const pays = ps.docs.map(snap).sort((a, b) => b.at - a.at);
  const canWrite = can(staff, "orders:edit", o.division);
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
          {moduleOn(settings, "finance") && can(staff, "invoices:view", o.division) && (
            <InvoicePanel
              order={{ id, ref: o.ref, total: o.total }}
              invoices={invoices}
              canCreate={can(staff, "invoices:create", o.division)}
              canVoid={can(staff, "invoices:void", o.division)}
              canPay={can(staff, "payments:record")}
              defaults={{ depositPercent: depositPctFor(o.total, settings), vatRate: settings.vatRate }}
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
            canPay={can(staff, "payments:record")}
          />
        )}
      </div>
    </div>
  );
}
