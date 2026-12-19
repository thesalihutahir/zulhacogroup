import "server-only";
import { db, FieldValue } from "./firebase-admin";
import { getSettings } from "./settings";
import { moduleOn } from "./modules";
import { issueInvoice } from "./finance";
import { depositNet } from "./core/invoice.js";
import { pricingRules } from "./core/pricing.js";

/** Turn an accepted quote into an order. Safe to call twice: an existing order for the request is returned instead. */
export async function startOrder({ quote: q, request: r, by }) {
  const exist = await db().collection("orders").where("requestId", "==", r.id).limit(1).get();
  if (!exist.empty) return { id: exist.docs[0].id, ...exist.docs[0].data(), existed: true };
  const now = Date.now(),
    o = db().collection("orders").doc();
  const order = {
    requestId: r.id,
    ref: r.ref,
    division: r.division,
    divisionLabel: r.divisionLabel,
    quoteId: q.id,
    customerEmail: r.customerEmail,
    customer: r.contact,
    total: q.total,
    paid: 0,
    status: "confirmed",
    delivery: { method: r.delivery || "delivery", address: r.city || "" },
    assignedTo: r.assignedTo || null,
    assignedName: r.assignedName || null,
    dueDate: r.deadline || null,
    createdAt: FieldValue.serverTimestamp(),
    history: [{ at: now, by, to: "confirmed", note: "Order created from accepted quote" }],
  };
  await o.set(order);
  await db()
    .collection("requests")
    .doc(r.id)
    .update({
      status: "converted",
      history: FieldValue.arrayUnion({ at: now, by, to: "converted", note: "Converted to order" }),
    });
  return { id: o.id, ...order };
}

/**
 * The first bill once a customer accepts: the whole amount for small jobs, otherwise the deposit
 * (both from the pricing rules). Returns the invoice, or null when invoicing is switched off or one already exists.
 */
export async function firstInvoice(order) {
  const s = await getSettings();
  if (!moduleOn(s, "finance")) return null;
  const prior = await db().collection("invoices").where("orderId", "==", order.id).limit(1).get();
  if (!prior.empty) {
    const d = prior.docs[0].data();
    return d.status === "void" ? null : { id: prior.docs[0].id, number: d.number, total: d.total, existed: true };
  }
  const rules = pricingRules(s.pricingRules);
  const pct = s.depositPercent || rules.depositPct;
  const full = !pct || pct >= 100 || Number(order.total) < rules.fullUpfrontUnder;
  const q = await db().collection("quotes").doc(order.quoteId).get();
  const items = full
    ? q.data().items.map(({ description, qty, unitPrice }) => ({ description, qty, unitPrice }))
    : [{ description: `Deposit (${pct}%) for ${order.ref}`, qty: 1, unitPrice: depositNet(order.total, pct) }];
  const inv = await issueInvoice({
    staff: { name: "Website (quote accepted)" },
    order,
    request: null,
    kind: full ? "full" : "deposit",
    items,
    dueDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
    notes: full ? "Payment in full before work starts." : `A ${pct}% deposit is due before work starts.`,
    vatRate: s.vatRate,
  });
  return { ...inv, kind: full ? "full" : "deposit" };
}
