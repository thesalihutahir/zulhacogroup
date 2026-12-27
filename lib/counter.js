import "server-only";
// The front desk: a walk-in sale from customer to receipt, taking money on any job, and the handover.
// Each part is saved on its own, so a sale interrupted half way is an ordinary job on the right step, never a lost one.
import { db, snap } from "./firebase-admin";
import { siteUrl, trackKeyFor, loadRequest } from "./api";
import { getSettings } from "./settings";
import { moduleOn } from "./modules";
import { assertPeriodOpen } from "./ledger";
import { issueInvoice, recordPayment, referenceKey } from "./finance";
import { switchToFull } from "./orders";
import { createStaffRequest } from "./requests";
import { checkLines, createQuote, deliver, acceptForCustomer, quoteTotal } from "./quotes";
import { overrideNeeded, pricingRules } from "./core/pricing.js";
import { balanceNet, outstandingMinor } from "./core/invoice.js";
import { toMinor, fromMinor } from "./core/ledger.js";
import { owedOn, jobStep } from "./core/job-flow.js";
import { itemsSummary } from "./core/jobs-list.js";
import { METHOD_LABEL, receiptMessage } from "./core/counter.js";
import { collectText, sigOk } from "./verify";
import { naira } from "./format";

const OPEN = ["issued", "part_paid"];
const oops = (message, code) => Object.assign(new Error(message), { code });

/**
 * A walk-in job. next: "request" (no price yet), "quote" (send the price and wait) or "pay" (the customer agreed:
 * the order and one bill for the whole job are ready for the payment). Returns { id, ref, orderId, owed, quoteUrl }.
 */
export async function startSale(sale, staff, next) {
  const settings = await getSettings(),
    rules = pricingRules(settings.pricingRules);
  let items = [];
  if (next !== "request") {
    items = await checkLines(sale.items, rules);
    if (!(quoteTotal(items) > 0)) throw oops("Add a price first, or save the job and price it later.");
    // The counter sells at the list price. A lower price goes through the quote, where a director must agree.
    if (items.some((i) => overrideNeeded(i) !== "none"))
      throw oops("That is below the price list. Save the job, then send the lower price for a director to approve.");
    if (next === "pay") await assertPeriodOpen(); // closed books: stop before anything is saved
  }
  const summary = items.length ? itemsSummary(items) : sale.summary || itemsSummary(sale.items);
  const r = await createStaffRequest({ ...sale, serviceTitle: summary || null }, staff, {
    extra: { summary: summary || null },
    tell: next === "request",
  });
  if (next === "request") return { id: r.id, ref: r.ref };
  const q = await createQuote(r, staff, {
    items,
    total: quoteTotal(items),
    overrideNeed: "none",
    overrideReason: "",
    notes: "",
    validDays: rules.quoteValidDays,
    status: next === "pay" ? "sent" : "draft",
  });
  if (next === "quote") {
    await deliver(q, r, staff);
    return { id: r.id, ref: r.ref, quoteUrl: quoteUrl(r) };
  }
  const { order } = await acceptForCustomer(q, r, staff, "Agreed at the front desk.", { full: true, tell: false });
  if (!order) throw oops(`The job is saved as ${r.ref}, but its bill was not. Open it under Jobs and try again.`);
  return { id: r.id, ref: r.ref, orderId: order.id, owed: owedOn(order) };
}

/** The link a customer without an account can open: their quote. */
export const quoteUrl = (r) => `${siteUrl()}/quote/${encodeURIComponent(r.ref)}?k=${trackKeyFor(r)}`;

/** What a job still owes in kobo: open bills plus anything not billed yet (with VAT when it is charged). */
function leftMinor(order, invoices, vatRate) {
  const billed = invoices.filter((i) => OPEN.includes(i.status)).reduce((s, i) => s + outstandingMinor(i), 0);
  const net = toMinor(balanceNet(order.total, invoices));
  return billed + net + Math.round((net * (Number(vatRate) || 0)) / 100);
}

/** Where a bank reference was used before: { ref, amount } or null. */
export async function referenceUsed(reference) {
  const key = referenceKey(reference);
  if (!key) return null;
  const d = await db().collection("bankRefs").doc(key).get();
  return d.exists ? { ref: d.data().ref, amount: d.data().amount } : null;
}

/**
 * Take money for a job without choosing an invoice. The oldest open bill is paid first; a deposit nobody has touched
 * is replaced by one bill for the whole job when the customer pays more than the deposit; anything not billed yet is
 * billed at that moment. More than the customer owes is refused. Returns the receipt.
 */
export async function takePayment({
  staff,
  orderId,
  amount,
  method,
  reference = "",
  note = "",
  sameReference = false,
}) {
  const settings = await getSettings(),
    minor = toMinor(amount),
    onceOnly = method !== "cash" && !sameReference;
  if (!(minor > 0)) throw oops("Enter the amount received.");
  const read = async () => snap(await db().collection("orders").doc(orderId).get());
  const bills = async () =>
    (await db().collection("invoices").where("orderId", "==", orderId).get()).docs
      .map(snap)
      .sort((a, b) => (a.createdMs || 0) - (b.createdMs || 0));
  const order = await read();
  if (order.status === "cancelled") throw oops("This job was cancelled. Money cannot be taken on it.");
  // Said before any bill is made or changed. recordPayment claims the reference again inside its transaction.
  const used = onceOnly ? await referenceUsed(reference) : null;
  if (used)
    throw oops(
      `This reference is already on a payment of ${naira(used.amount)} for ${used.ref}. Check it is not the same payment.`,
      "reference_used"
    );
  const base = { staff, orderId, method, reference, note };
  let invoice = null;
  if (!moduleOn(settings, "finance")) {
    if (minor > toMinor(owedOn(order))) throw oops(`That is more than the customer owes (${naira(owedOn(order))}).`);
    await recordPayment({ ...base, amount, onceOnly });
  } else {
    let invs = await bills();
    const left = leftMinor(order, invs, settings.vatRate);
    if (minor > left)
      throw oops(
        left > 0
          ? `That is more than the customer owes (${naira(fromMinor(left))}).`
          : "This job is already paid in full."
      );
    let open = invs.filter((i) => OPEN.includes(i.status));
    const covers = () => open.reduce((s, i) => s + outstandingMinor(i), 0) >= minor;
    if (!covers() && open.length === 1 && open[0].kind === "deposit" && !open[0].paid && !open[0].credited) {
      await switchToFull(open[0].id, staff.name || staff.email);
      invs = await bills();
      open = invs.filter((i) => OPEN.includes(i.status));
    }
    if (!covers()) {
      await issueInvoice({
        staff,
        order,
        request: null,
        kind: "balance",
        items: [{ description: `Balance for ${order.ref}`, qty: 1, unitPrice: balanceNet(order.total, invs) }],
        dueDate: new Date().toISOString().slice(0, 10),
        notes: "",
        vatRate: settings.vatRate,
      });
      open = (await bills()).filter((i) => OPEN.includes(i.status));
    }
    let rest = minor;
    for (const i of open) {
      if (!(rest > 0)) break;
      const part = Math.min(rest, outstandingMinor(i));
      try {
        await recordPayment({
          ...base,
          invoiceId: i.id,
          amount: fromMinor(part),
          onceOnly: onceOnly && rest === minor, // one bank payment shared by two bills keeps its one reference
        });
      } catch (e) {
        if (rest === minor) throw e;
        throw oops(
          `${naira(fromMinor(minor - rest))} was saved. The other ${naira(fromMinor(rest))} was not: ${e.message} Record that part again.`,
          "part_saved"
        );
      }
      rest -= part;
      invoice = i;
    }
  }
  return receiptFor(await read(), {
    amount: fromMinor(minor),
    method,
    reference,
    invoice,
    by: staff.name || staff.email,
  });
}

/** What the "money received" screen, the WhatsApp message and the printed receipt show. */
async function receiptFor(order, { amount, method, reference, invoice, by }) {
  const r = await loadRequest(order.requestId),
    code = jobStep(r, order).step === "done" ? null : collectText(order.ref),
    owed = owedOn(order);
  const receipt = {
    amount,
    owed,
    number: invoice ? invoice.number.replace(/^INV/, "RCT") : null,
    invoiceId: invoice?.id || null,
    name: order.customer?.name || "",
    phone: order.customer?.phone || "",
    ref: order.ref,
    what: order.summary || "",
    method: METHOD_LABEL[method]?.[0] || method,
    into: METHOD_LABEL[method]?.[1] || "",
    reference,
    by,
    at: Date.now(),
    code,
    link:
      invoice && r
        ? `${siteUrl()}/invoice/${encodeURIComponent(invoice.number)}?${new URLSearchParams({ view: "receipt", k: trackKeyFor(r) })}`
        : null,
  };
  return { ...receipt, message: receiptMessage(receipt) };
}

const last10 = (p) =>
  String(p || "")
    .replace(/\D/g, "")
    .slice(-10);

/** What staff see before handing a job over. */
export function handoverCard(o) {
  const step = jobStep(null, o).step;
  return {
    orderId: o.id,
    id: o.requestId,
    ref: o.ref,
    name: o.customer?.name || o.customerEmail || "",
    what: o.summary || o.divisionLabel || "",
    phoneEnd: last10(o.customer?.phone).slice(-4),
    total: Number(o.total) || 0,
    paid: Number(o.paid) || 0,
    owed: owedOn(o),
    state: step === "ready" ? "ready" : step === "done" ? "done" : "not_ready",
  };
}

/**
 * Find the job for a code: scanned (kind "o" or "r" with its key and signature) or the 8 letters typed alone. A
 * receipt's code opens the job it paid for. Returns the order or null.
 */
export async function orderForCode({ kind, key, sig }) {
  const clean = String(sig || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (clean.length !== 8) return null;
  const by = async (field, v) => {
    const s = await db().collection("orders").where(field, "==", v).limit(1).get();
    return s.empty ? null : snap(s.docs[0]);
  };
  if (kind === "o" && key) return sigOk("o", key, clean) ? by("ref", key) : null;
  if (kind === "r" && key) {
    if (!sigOk("r", key, clean)) return null;
    const i = await db().collection("invoices").where("number", "==", key).limit(1).get();
    if (i.empty || !(i.docs[0].data().paid > 0)) return null;
    const o = await db().collection("orders").doc(i.docs[0].data().orderId).get();
    return o.exists ? snap(o) : null;
  }
  // Typed on its own: only a job that is waiting can match, so the ready ones are tried first, then recent ones.
  const ready = await Promise.all(
    ["ready", "delivered"].map((st) => db().collection("orders").where("status", "==", st).get())
  );
  const hit = ready.flatMap((x) => x.docs).find((d) => sigOk("o", d.data().ref, clean));
  if (hit) return snap(hit);
  const recent = await db().collection("orders").orderBy("createdAt", "desc").limit(300).get();
  const old = recent.docs.find((d) => sigOk("o", d.data().ref, clean));
  return old ? snap(old) : null;
}

/** Without a code: the full phone number must match the one on the job. */
export const phoneMatches = (order, given) => {
  const a = last10(order.customer?.phone);
  return a.length === 10 && last10(given) === a;
};
