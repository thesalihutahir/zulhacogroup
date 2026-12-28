import "server-only";
import { db, FieldValue } from "./firebase-admin";
import { getSettings } from "./settings";
import { moduleOn } from "./modules";
import { issueInvoice } from "./finance";
import { reverseJournal } from "./ledger";
import { depositNet } from "./core/invoice.js";
import { pricingRules } from "./core/pricing.js";
import { siteUrl, trackKeyFor } from "./api";
import { sendEmail, wrap, button } from "./email";
import { naira } from "./format";
import { itemsSummary } from "./core/jobs-list.js";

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
    summary: itemsSummary(q.items) || r.summary || r.serviceTitle || null,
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
 * (both from the pricing rules). `whole` bills everything at once: at the front desk one bill takes every part
 * payment and shows the balance. Returns the invoice, or null when invoicing is switched off or one already exists.
 */
export async function firstInvoice(order, { whole = false, by = "Website (quote accepted)" } = {}) {
  const s = await getSettings();
  if (!moduleOn(s, "finance")) return null;
  const prior = await db().collection("invoices").where("orderId", "==", order.id).limit(1).get();
  if (!prior.empty) {
    const d = prior.docs[0].data();
    return d.status === "void" ? null : { id: prior.docs[0].id, number: d.number, total: d.total, existed: true };
  }
  const rules = pricingRules(s.pricingRules);
  const pct = s.depositPercent || rules.depositPct;
  const full = whole || !pct || pct >= 100 || Number(order.total) < rules.fullUpfrontUnder;
  const q = await db().collection("quotes").doc(order.quoteId).get();
  const items = full
    ? q.data().items.map(({ description, qty, unitPrice }) => ({ description, qty, unitPrice }))
    : [{ description: `Deposit (${pct}%) for ${order.ref}`, qty: 1, unitPrice: depositNet(order.total, pct) }];
  const inv = await issueInvoice({
    staff: { name: by },
    order,
    request: null,
    kind: full ? "full" : "deposit",
    items,
    dueDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
    notes: whole ? "" : full ? "Payment in full before work starts." : `A ${pct}% deposit is due before work starts.`,
    vatRate: s.vatRate,
  });
  return { ...inv, kind: full ? "full" : "deposit" };
}

/**
 * The client chose to pay the whole job now instead of the deposit. Only while the deposit invoice is untouched
 * (nothing paid or credited, no payment in progress): it is voided (its ledger entry reversed) and one invoice for
 * the full quote is issued in its place. `staffName`: staff did it because the client paid more than the deposit.
 * Returns the new invoice.
 */
export async function switchToFull(invoiceId, staffName = null) {
  const who = staffName || "Website (client chose to pay in full)";
  const ref = db().collection("invoices").doc(invoiceId),
    d = await ref.get(),
    inv = d.exists ? { id: d.id, ...d.data() } : null;
  if (!inv || inv.kind !== "deposit" || inv.status !== "issued")
    throw new Error("This invoice can no longer be changed.");
  if ((inv.paid || 0) > 0 || (inv.credited || 0) > 0) throw new Error("A payment is already recorded on this invoice.");
  const since = Date.now() - 90 * 60000;
  const tries = await db().collection("paymentAttempts").where("targetId", "==", inv.id).get();
  if (tries.docs.some((t) => t.data().status === "pending" && (t.data().createdMs || 0) > since))
    throw new Error(
      staffName
        ? "The client started paying the deposit online in the last hour. Take only the deposit for now, or wait for that payment to finish."
        : "A payment on the deposit was started in the last hour. If you have not paid it, try again later."
    );
  if (tries.docs.some((t) => ["amount_mismatch", "needs_review"].includes(t.data().status)))
    throw new Error("A payment on the deposit is being checked. This can be changed once that is settled.");
  const od = await db().collection("orders").doc(inv.orderId).get();
  const order = { id: od.id, ...od.data() };
  const q = await db().collection("quotes").doc(order.quoteId).get();
  const s = await getSettings();
  await reverseJournal(`invoice-${inv.id}`, who, "Client chose to pay in full");
  await ref.update({
    status: "void",
    voidedBy: staffName || "Client chose to pay in full",
    voidedAt: FieldValue.serverTimestamp(),
  });
  const full = await issueInvoice({
    staff: { name: who },
    order,
    request: null,
    kind: "full",
    items: q.data().items.map(({ description, qty, unitPrice }) => ({ description, qty, unitPrice })),
    dueDate: inv.dueDate || null,
    notes: "Payment in full before work starts.",
    vatRate: inv.vatRate ?? s.vatRate,
  });
  return { ...full, kind: "full", replaced: inv.number };
}

/**
 * A quote was accepted (by the client online, or by Sales for a client who said yes by phone): the order and the
 * first bill are made at once and the client gets the pay link. Returns { order, invoice, payUrl } (invoice null when
 * invoicing is off or something failed: staff are then told to bill by hand). `tell: false` skips the invoice email.
 */
export async function billAccepted({ quote, request: r, by, full = false, tell = true }) {
  let order = null,
    inv = null;
  try {
    order = await startOrder({ quote: { ...quote, status: "accepted" }, request: r, by });
    inv = await firstInvoice(order, full ? { whole: true, by } : {});
  } catch (e) {
    console.error("billAccepted: order or invoice not created", e?.message);
  }
  const payUrl = inv ? `/invoice/${encodeURIComponent(inv.number)}/pay?k=${trackKeyFor(r)}` : null;
  if (tell && inv && !inv.existed && r.customerEmail)
    await sendEmail({
      to: r.customerEmail,
      event: "invoice.issued",
      subject: `Invoice ${inv.number} for ${r.ref}`,
      html: wrap(
        "Thank you. Your order is placed.",
        `<p>${inv.kind === "deposit" ? "Deposit due" : "Amount due"}: <strong>${naira(inv.total)}</strong>. You can also choose to pay the full amount. We start work once it is paid.</p>${button(`${siteUrl()}${payUrl}`, "Pay now")}`
      ),
    });
  return { order, invoice: inv, payUrl };
}
