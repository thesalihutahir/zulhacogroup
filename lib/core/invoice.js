import { toMinor, fromMinor } from "./ledger.js";

/** Totals for an invoice. Prices are in naira; maths is done in kobo so it always adds up. */
export function computeInvoice(items, vatRate = 0) {
  const lines = items.map((i) => ({
    description: i.description,
    qty: Number(i.qty),
    unitPrice: Number(i.unitPrice),
    amountMinor: Math.round(Number(i.qty) * toMinor(i.unitPrice)),
  }));
  const net = lines.reduce((s, l) => s + l.amountMinor, 0),
    vat = Math.round((net * (Number(vatRate) || 0)) / 100);
  return {
    lines,
    netMinor: net,
    vatMinor: vat,
    totalMinor: net + vat,
    net: fromMinor(net),
    vat: fromMinor(vat),
    total: fromMinor(net + vat),
  };
}
/** What is still owed on an invoice after payments and credit notes. */
export const outstandingMinor = (inv) =>
  Math.max(0, toMinor(inv.total) - toMinor(inv.paid || 0) - toMinor(inv.credited || 0));
export function invoiceStatus(inv) {
  if (inv.status === "void") return "void";
  const out = outstandingMinor(inv);
  if (out === 0) return "paid";
  return toMinor(inv.paid || 0) > 0 ? "part_paid" : "issued";
}
export const addMoney = (a, b) => fromMinor(toMinor(a || 0) + toMinor(b || 0));
export const depositNet = (quoteTotal, percent) => fromMinor(Math.round((toMinor(quoteTotal) * Number(percent)) / 100));
/** Net amount still to invoice on an order (quote total minus what active invoices already cover). */
export function balanceNet(orderTotal, invoices) {
  const billed = invoices.filter((i) => i.status !== "void").reduce((s, i) => s + toMinor(i.net), 0);
  return fromMinor(Math.max(0, toMinor(orderTotal) - billed));
}
