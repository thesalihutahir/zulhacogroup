// The order part of a job, shaped for the Android app (display strings worked out here). Used by
// /api/app/orders/[id] and, inside a job, by /api/app/requests/[id].
import { ORDER_STATUS, ORDER_FLOW } from "@/lib/constants";
import { statusTone } from "@/lib/status";
import { outstandingMinor } from "@/lib/core/invoice.js";
import { orderRow } from "@/lib/core/app-shape.js";

const INVOICE_LABEL = { issued: "Unpaid", part_paid: "Part paid", paid: "Paid", void: "Void" };

/** p: the result of loadOrderPage. */
export function orderForApp(p) {
  const { o } = p;
  const flow = ORDER_FLOW[o.division] || ORDER_FLOW.core;
  const all = [...new Set([...flow, "on_hold", "cancelled"])];
  return {
    ...orderRow(o),
    email: o.customer?.email || "",
    requestId: o.requestId || null,
    notes: o.notes || "",
    statusLabel: ORDER_STATUS[o.status] || o.status,
    statusTone: statusTone("order", o.status),
    progress: flow.map((s) => ({ id: s, label: ORDER_STATUS[s] })),
    delivery: { method: o.delivery?.method || "delivery", address: o.delivery?.address || "" },
    payments: p.pays.map((x) => ({
      at: x.at,
      amount: x.amount,
      method: x.method,
      reference: x.reference || "",
      recordedBy: x.recordedBy || "",
    })),
    invoicesShown: p.showInvoices,
    invoices: p.showInvoices
      ? p.invoices.map((i) => ({
          ...i,
          open: outstandingMinor(i) / 100,
          statusLabel: INVOICE_LABEL[i.status] || i.status,
          tone: statusTone("invoice", i.status),
        }))
      : [],
    canCreateInvoice: p.canCreateInvoice,
    canVoid: p.canVoid,
    canPay: p.canPay,
    defaults: p.defaults,
    history: [...(o.history || [])].reverse().map((h) => ({
      at: h.at,
      by: h.by,
      to: h.to,
      toLabel: h.to ? ORDER_STATUS[h.to] || h.to : "",
      note: h.note || "",
    })),
    canEdit: p.canWrite,
    statusOptions: all.filter((s) => ORDER_STATUS[s]).map((value) => ({ value, label: ORDER_STATUS[value] })),
  };
}
