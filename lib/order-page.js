// Everything the order page shows, loaded once for the website page (/admin/orders/[id])
// and the Android app (/api/app/orders/[id]).
import { db, snap } from "@/lib/firebase-admin";
import { can } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { pricingRules } from "@/lib/core/pricing.js";

/** The deposit to suggest: Settings first, then the pricing rules (70%, or the full amount for small jobs). */
export const depositPctFor = (total, settings) => {
  if (settings.depositPercent) return settings.depositPercent;
  const r = pricingRules(settings.pricingRules);
  return Number(total) < r.fullUpfrontUnder ? null : r.depositPct;
};

/** null when the order does not exist or this person may not see it. */
export async function loadOrderPage(staff, id) {
  const o = snap(await db().collection("orders").doc(id).get());
  if (!o || !can(staff, "orders:view", o.division)) return null;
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
  return {
    o,
    invoices,
    pays: ps.docs.map(snap).sort((a, b) => b.at - a.at),
    canWrite: can(staff, "orders:edit", o.division),
    canPay: can(staff, "payments:take", o.division) || can(staff, "payments:record", o.division),
    canHandOver: can(staff, "orders:handover", o.division) || can(staff, "orders:edit", o.division),
    showInvoices: moduleOn(settings, "finance") && can(staff, "invoices:view", o.division),
    canCreateInvoice: can(staff, "invoices:create", o.division),
    canVoid: can(staff, "invoices:void", o.division),
    defaults: { depositPercent: depositPctFor(o.total, settings), vatRate: settings.vatRate },
  };
}
