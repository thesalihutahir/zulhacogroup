import "server-only";
import { db, FieldValue, snap } from "./firebase-admin";
import { addJournal, assertPeriodOpen } from "./ledger";
import * as L from "./core/ledger.js";
import { computeInvoice, invoiceStatus, addMoney, outstandingMinor } from "./core/invoice.js";

/** INV-/CN-<year>-<sequence>, one counter per prefix and year. */
export async function nextNumber(prefix) {
  const year = new Date(Date.now() + 3600000).getUTCFullYear(),
    ref = db().collection("counters").doc(`${prefix}-${year}`);
  const n = await db().runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const next = (s.exists ? s.data().n : 0) + 1;
    tx.set(ref, { n: next });
    return next;
  });
  return `${prefix}-${year}-${String(n).padStart(4, "0")}`;
}
/** The same bank reference typed twice usually means one payment recorded twice. Spaces, dashes and case are ignored. */
export const referenceKey = (reference) =>
  String(reference || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const who = (staff) => staff?.name || staff?.email || "system";

/** Create an invoice and post it to the ledger in one atomic commit. If the books are closed, nothing is kept. */
export async function issueInvoice({ staff, order, request, kind, items, dueDate, notes, vatRate }) {
  const c = computeInvoice(items, vatRate);
  if (c.netMinor <= 0) throw new Error("An invoice must have a positive amount.");
  await assertPeriodOpen();
  const number = await nextNumber("INV"),
    ref = db().collection("invoices").doc();
  const now = Date.now(),
    batch = db().batch();
  addJournal(batch, {
    id: `invoice-${ref.id}`,
    memo: `Invoice ${number} (${order.ref})`,
    source: { type: "invoice", id: ref.id, ref: number },
    lines: L.invoiceIssue({ division: order.division, net: c.netMinor, vat: c.vatMinor }),
    by: who(staff),
  });
  batch.set(ref, {
    number,
    orderId: order.id,
    requestId: order.requestId,
    ref: order.ref,
    division: order.division,
    divisionLabel: order.divisionLabel,
    kind,
    customer: order.customer,
    customerEmail: order.customerEmail || null,
    items: c.lines.map((l) => ({ description: l.description, qty: l.qty, unitPrice: l.unitPrice })),
    net: c.net,
    vatRate: Number(vatRate) || 0,
    vat: c.vat,
    total: c.total,
    paid: 0,
    credited: 0,
    status: "issued",
    dueDate: dueDate || null,
    notes: notes || "",
    createdBy: who(staff),
    createdAt: FieldValue.serverTimestamp(),
    createdMs: now,
  });
  await batch.commit();
  return { id: ref.id, number, total: c.total };
}

/** Record money received, all in one transaction: the journal, the payment, the order's and the invoice's paid
 *  amounts. Payments tied to an invoice reduce it; others are held as customer deposits. Amounts are worked out in
 *  kobo from fresh reads, so two payments at the same moment can neither lose an update nor overpay.
 *  `paymentId` makes the call idempotent (online payments use the Paystack reference): a repeat throws code "duplicate".
 *  `onceOnly` (payments typed in by hand) refuses a bank reference already used, with code "reference_used". The
 *  reference is claimed in the same transaction, so two people entering one alert together cannot both succeed. */
export async function recordPayment({
  staff,
  orderId,
  invoiceId,
  amount,
  method,
  reference,
  note,
  paymentId = null,
  onceOnly = false,
}) {
  const minor = L.toMinor(amount);
  if (!(minor > 0)) throw new Error("Enter an amount above zero.");
  await assertPeriodOpen();
  const oref = db().collection("orders").doc(orderId),
    iref = invoiceId ? db().collection("invoices").doc(invoiceId) : null;
  const pref = paymentId ? db().collection("payments").doc(paymentId) : db().collection("payments").doc();
  try {
    await db().runTransaction(async (tx) => {
      if (paymentId && (await tx.get(pref)).exists) {
        const e = new Error("This payment has already been recorded.");
        e.code = "duplicate";
        throw e;
      }
      const key = onceOnly ? referenceKey(reference) : "",
        kref = key ? db().collection("bankRefs").doc(key) : null;
      const used = kref ? await tx.get(kref) : null;
      if (used?.exists) {
        const u = used.data(),
          e = new Error(
            `This reference is already on a payment of ₦${Number(u.amount).toLocaleString("en-NG")} for ${u.ref}. Check it is not the same payment.`
          );
        e.code = "reference_used";
        throw e;
      }
      const od = await tx.get(oref);
      if (!od.exists) throw new Error("Order not found.");
      const order = snap(od);
      let inv = null;
      if (iref) {
        const id = await tx.get(iref);
        if (!id.exists || id.data().orderId !== orderId) throw new Error("Invoice not found for this order.");
        inv = snap(id);
        if (!["issued", "part_paid"].includes(inv.status)) throw new Error("This invoice is not open for payment.");
        if (minor > outstandingMinor(inv)) throw new Error("That is more than the invoice still owes.");
      }
      addJournal(tx, {
        id: `payment-${pref.id}`,
        memo: `Payment ${order.ref}${inv ? ` (${inv.number})` : " (deposit)"}`,
        source: { type: "payment", id: pref.id, ref: order.ref, name: order.customer?.name || null },
        lines: L.customerPayment({ division: order.division, amount: minor, method, toDeposits: !inv }),
        by: who(staff),
      });
      if (kref) tx.create(kref, { paymentId: pref.id, ref: order.ref, amount: L.fromMinor(minor), at: Date.now() });
      tx.create(pref, {
        orderId,
        invoiceId: invoiceId || null,
        ref: order.ref,
        amount: L.fromMinor(minor),
        method,
        reference: reference || "",
        note: note || "",
        recordedBy: who(staff),
        at: FieldValue.serverTimestamp(),
      });
      tx.update(oref, {
        paid: addMoney(order.paid, L.fromMinor(minor)),
        history: FieldValue.arrayUnion({
          at: Date.now(),
          by: who(staff),
          note: `Payment recorded: ₦${L.fromMinor(minor).toLocaleString("en-NG")} (${method})`,
        }),
      });
      if (inv) {
        const paid = addMoney(inv.paid, L.fromMinor(minor));
        tx.update(iref, { paid, status: invoiceStatus({ ...inv, paid }) });
      }
    });
  } catch (e) {
    if (paymentId && /already exists|ALREADY_EXISTS/i.test(e.message || "")) {
      const d = new Error("This payment has already been recorded.");
      d.code = "duplicate";
      throw d;
    }
    throw e;
  }
  return pref.id;
}
