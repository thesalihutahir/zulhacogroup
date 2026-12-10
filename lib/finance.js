import "server-only";
import { db, FieldValue, snap } from "./firebase-admin";
import { postJournal } from "./ledger";
import * as L from "./core/ledger.js";
import { computeInvoice, invoiceStatus, addMoney, outstandingMinor } from "./core/invoice.js";

/** INV-/CN-<year>-<sequence>, one counter per prefix and year. */
export async function nextNumber(prefix) {
  const year = new Date(Date.now() + 3600000).getUTCFullYear(), ref = db().collection("counters").doc(`${prefix}-${year}`);
  const n = await db().runTransaction(async (tx) => { const s = await tx.get(ref); const next = (s.exists ? s.data().n : 0) + 1; tx.set(ref, { n: next }); return next; });
  return `${prefix}-${year}-${String(n).padStart(4, "0")}`;
}
const who = (staff) => staff?.name || staff?.email || "system";

/** Create an invoice and post it to the ledger. If the books are closed, nothing is kept. */
export async function issueInvoice({ staff, order, request, kind, items, dueDate, notes, vatRate }) {
  const c = computeInvoice(items, vatRate);
  if (c.netMinor <= 0) throw new Error("An invoice must have a positive amount.");
  const number = await nextNumber("INV"), ref = db().collection("invoices").doc();
  const now = Date.now();
  await postJournal({ id: `invoice-${ref.id}`, memo: `Invoice ${number} (${order.ref})`, source: { type: "invoice", id: ref.id, ref: number }, lines: L.invoiceIssue({ division: order.division, net: c.netMinor, vat: c.vatMinor }), by: who(staff) });
  await ref.set({
    number, orderId: order.id, requestId: order.requestId, ref: order.ref, division: order.division, divisionLabel: order.divisionLabel, kind,
    customer: order.customer, customerEmail: order.customerEmail || null, items: c.lines.map((l) => ({ description: l.description, qty: l.qty, unitPrice: l.unitPrice })),
    net: c.net, vatRate: Number(vatRate) || 0, vat: c.vat, total: c.total, paid: 0, credited: 0, status: "issued", dueDate: dueDate || null, notes: notes || "",
    createdBy: who(staff), createdAt: FieldValue.serverTimestamp(), createdMs: now,
  });
  return { id: ref.id, number, total: c.total };
}

/** Record money received. Payments tied to an invoice reduce it; others are held as customer deposits. */
export async function recordPayment({ staff, orderId, invoiceId, amount, method, reference, note }) {
  const od = await db().collection("orders").doc(orderId).get();
  if (!od.exists) throw new Error("Order not found.");
  const order = snap(od), minor = L.toMinor(amount);
  if (minor <= 0) throw new Error("Enter an amount above zero.");
  let inv = null;
  if (invoiceId) {
    const id = await db().collection("invoices").doc(invoiceId).get();
    if (!id.exists || id.data().orderId !== orderId) throw new Error("Invoice not found for this order.");
    inv = snap(id);
    if (!["issued", "part_paid"].includes(inv.status)) throw new Error("This invoice is not open for payment.");
    if (minor > outstandingMinor(inv)) throw new Error("That is more than the invoice still owes.");
  }
  const pref = db().collection("payments").doc();
  await postJournal({ id: `payment-${pref.id}`, memo: `Payment ${order.ref}${inv ? ` (${inv.number})` : " (deposit)"}`, source: { type: "payment", id: pref.id, ref: order.ref }, lines: L.customerPayment({ division: order.division, amount: minor, method, toDeposits: !inv }), by: who(staff) });
  await pref.set({ orderId, invoiceId: invoiceId || null, ref: order.ref, amount, method, reference: reference || "", note: note || "", recordedBy: who(staff), at: FieldValue.serverTimestamp() });
  await db().collection("orders").doc(orderId).update({ paid: FieldValue.increment(amount), history: FieldValue.arrayUnion({ at: Date.now(), by: who(staff), note: `Payment recorded: ₦${Number(amount).toLocaleString("en-NG")} (${method})` }) });
  if (inv) { const paid = addMoney(inv.paid, amount); await db().collection("invoices").doc(invoiceId).update({ paid, status: invoiceStatus({ ...inv, paid }) }); }
  return pref.id;
}

/** Called from the Paystack webhook once a customer has paid an invoice online. */
export async function confirmInvoicePayment(reference, amountKobo, channel) {
  const d = await db().collection("invoicePayments").doc(reference).get();
  if (!d.exists) return "unknown";
  const p = snap(d);
  if (p.status === "success") return "duplicate";
  if (Number(amountKobo) !== L.toMinor(p.amount)) { await d.ref.update({ status: "amount_mismatch" }); return "mismatch"; }
  await recordPayment({ staff: { name: "Paystack" }, orderId: p.orderId, invoiceId: p.invoiceId, amount: p.amount, method: "paystack", reference, note: channel ? `Online (${channel})` : "Online" });
  await d.ref.update({ status: "success", paidAt: FieldValue.serverTimestamp() });
  return "ok";
}
