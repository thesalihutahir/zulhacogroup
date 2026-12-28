import "server-only";
import crypto from "crypto";
import { db, FieldValue, snap } from "./firebase-admin";
import { addJournal, assertPeriodOpen } from "./ledger";
import { nextNumber } from "./finance";
import { flagIssue } from "./money-issues";
import { notWhileClearing } from "./clearing";
import { can } from "./rbac";
import { proveIdentity } from "./prove";
import { notifyDirectors } from "./notify";
import { refundsAlone } from "./core/transfers.js";
import { refund as askPaystack, findRefund, refused } from "./paystack";
import * as L from "./core/ledger.js";

// A refund: one person asks, a different person approves, then Paystack is told once under our own reference. The CEO
// and the CFO need nobody else: they prove who they are, and the other directors are told.
// awaiting_approval -> sending -> pending (Paystack has it) -> processed. "unconfirmed" = no clear answer yet.

const HOLDS = ["awaiting_approval", "sending", "unconfirmed", "pending", "processed"];
/** Asked for and possibly at Paystack: a webhook may finish any of these. */
const IN_FLIGHT = ["sending", "unconfirmed", "pending"];
const div = (d) => (d === "group" ? null : d || null);

/** Asking needs payments:refund, approving payments:refund_approve; the same person only when it is the CEO or CFO. */
export const canRefund = (staff, division = null) =>
  can(staff, "payments:refund", div(division)) || refundsAlone(staff);
export const seesRefund = (staff, division = null) =>
  canRefund(staff, division) || can(staff, "payments:refund_approve", div(division));
export const canApproveRefund = (staff, r) =>
  r.requestedByUid !== staff.uid && can(staff, "payments:refund_approve", div(r.division));
/** Their own refund, waiting for nobody but them. */
export const canFinishRefund = (staff, r) => r.requestedByUid === staff.uid && refundsAlone(staff);

export async function requestRefund({ staff, paymentId, amount, reason }) {
  const pref = db().collection("payments").doc(paymentId),
    pd = await pref.get();
  if (!pd.exists) throw new Error("Payment not found.");
  const pay = snap(pd),
    order = await db().collection("orders").doc(pay.orderId).get(),
    division = order.exists ? order.data().division : null;
  if (!canRefund(staff, division)) throw new Error("You cannot ask for refunds in this division.");
  if (pay.method !== "paystack" || !pay.reference)
    throw new Error(
      "Only online (Paystack) payments can be refunded from here. Refund cash or transfers by bank and record a credit note."
    );
  const id = `zgr-${crypto.randomBytes(12).toString("hex")}`,
    prior = db().collection("refunds").where("paymentId", "==", paymentId);
  let amountKobo = 0;
  await db().runTransaction(async (tx) => {
    // Touching the payment makes two requests at the same moment run one after the other, each seeing the last.
    await tx.get(pref);
    const held = (await prior.get()).docs
      .map((d) => d.data())
      .filter((r) => HOLDS.includes(r.status))
      .reduce((s, r) => s + r.amountKobo, 0);
    const max = L.toMinor(pay.amount) - held;
    amountKobo = amount ? L.toMinor(amount) : max;
    if (amountKobo <= 0 || amountKobo > max)
      throw new Error(`You can refund up to ₦${(Math.max(0, max) / 100).toLocaleString("en-NG")} on this payment.`);
    tx.update(pref, { refundAskedMs: Date.now() });
    tx.create(db().collection("refunds").doc(id), {
      paymentId,
      reference: pay.reference,
      invoiceId: pay.invoiceId || null,
      orderId: pay.orderId,
      orderRef: pay.ref || null,
      name: (order.exists && order.data().customer?.name) || null,
      division,
      amountKobo,
      reason,
      status: "awaiting_approval",
      requestedBy: staff.name || staff.email,
      requestedByUid: staff.uid,
      createdAt: FieldValue.serverTimestamp(),
      createdMs: Date.now(),
    });
  });
  return { id, amountKobo, division, ref: pay.ref };
}

/** Move a refund from one state to another only if it is still in the first: two taps cannot both send it. */
async function move(id, from, patch, check) {
  const ref = db().collection("refunds").doc(String(id));
  let r = null;
  await db().runTransaction(async (tx) => {
    const d = await tx.get(ref);
    if (!d.exists) throw new Error("Refund not found.");
    r = snap(d);
    if (!from.includes(r.status)) throw new Error("This refund has already been dealt with.");
    if (check) check(r);
    tx.update(ref, patch);
  });
  return { ...r, ...patch };
}

export async function declineRefund({ staff, id, note = "" }) {
  return move(
    id,
    ["awaiting_approval"],
    { status: "declined", declinedBy: staff.name || staff.email, declineNote: String(note).slice(0, 300) },
    // the person who asked may withdraw it
    (r) => {
      if (r.requestedByUid !== staff.uid && !canApproveRefund(staff, r))
        throw new Error("You cannot decline this refund.");
    }
  );
}

/** The CEO or CFO refunds in one go. `proof`: { idToken } or { phoneKey }. */
export async function sendRefund({ staff, paymentId, amount, reason, proof }) {
  if (!refundsAlone(staff))
    throw Object.assign(new Error("Another person must approve a refund you ask for."), { status: 403 });
  await notWhileClearing();
  await proveIdentity(staff, proof);
  const { id } = await requestRefund({ staff, paymentId, amount, reason });
  try {
    return await approveRefund({ staff, id, confirmed: true });
  } catch (e) {
    throw new Error(`${e.message} The refund is saved: finish it from Money, Paystack.`);
  }
}

/** A second person says yes, or the CEO or CFO confirms their own: the refund is sent to Paystack. Returns its new status. */
export async function approveRefund({ staff, id, confirmed = false, proof = {} }) {
  await notWhileClearing();
  if (!confirmed) {
    const d = await db().collection("refunds").doc(String(id)).get();
    if (d.exists && d.data().status === "awaiting_approval" && canFinishRefund(staff, d.data()))
      await proveIdentity(staff, proof);
  }
  const r = await move(
    id,
    ["awaiting_approval"],
    {
      status: "sending",
      approvedBy: staff.name || staff.email,
      approvedByUid: staff.uid,
      sentMs: Date.now(),
    },
    (x) => {
      if (canFinishRefund(staff, x)) return;
      if (x.requestedByUid === staff.uid) throw new Error("Another person must approve a refund you asked for.");
      if (!canApproveRefund(staff, x)) throw new Error("You cannot approve this refund.");
    }
  );
  // Nobody approved it, so the other directors see it leave.
  if (r.requestedByUid === staff.uid)
    await notifyDirectors(
      {
        title: `${r.approvedBy} is refunding ₦${(r.amountKobo / 100).toLocaleString("en-NG")}`,
        body: `To ${r.name || r.orderRef || "a customer"}: ${r.reason}`,
        href: "/admin/finance/payments",
        type: "money",
      },
      { excludeUid: staff.uid }
    );
  const ref = db().collection("refunds").doc(r.id);
  try {
    const d = await askPaystack({
      reference: r.reference,
      amountKobo: r.amountKobo,
      note: r.reason,
      refundReference: r.id,
    });
    // Paystack's "processed" message can arrive first, so only move on from "sending".
    await move(r.id, ["sending"], { status: "pending", paystackId: d.id ?? null }).catch(() => {});
    return { ...r, status: "pending" };
  } catch (e) {
    const status = refused(e) ? "failed" : "unconfirmed";
    console.error("refund send", r.id, e.message);
    await move(r.id, ["sending"], { status, error: String(e.message).slice(0, 200) }).catch(() => {});
    if (status === "failed") return { ...r, status, error: e.message };
    return { ...snap(await ref.get()) };
  }
}

const WAIT_MS = 10 * 60000;
/** Ask Paystack what happened to a refund we have no final answer for. Never sends anything. */
export async function checkRefund(id) {
  const d = await db().collection("refunds").doc(String(id)).get();
  if (!d.exists) throw new Error("Refund not found.");
  const r = snap(d);
  if (!IN_FLIGHT.includes(r.status)) return r.status;
  const p = await findRefund(r.id);
  if (!p) {
    // Refunds asked for before we used our own references cannot be looked up this way: leave them to the webhook.
    if (!/^zgr-/.test(r.id) || r.status === "pending" || Date.now() - (r.sentMs || 0) < WAIT_MS) return r.status;
    await move(r.id, ["sending", "unconfirmed"], {
      status: "failed",
      error: "Paystack never received it, so no money moved. Ask for the refund again.",
    }).catch(() => {});
    return "failed";
  }
  if (p.status === "processed") {
    await refundProcessed({ refund_reference: r.id, transaction_reference: r.reference, amount: p.amount });
    return "processed";
  }
  if (p.status === "failed") {
    await move(r.id, IN_FLIGHT, { status: "failed", error: "Paystack could not complete it." }).catch(() => {});
    return "failed";
  }
  if (r.status !== "pending")
    await move(r.id, ["sending", "unconfirmed"], { status: "pending", paystackId: p.id ?? null }).catch(() => {});
  return "pending";
}

/** Which of our refunds is Paystack talking about? By our own reference; otherwise by payment and exact amount. */
async function matchRefund(data) {
  const own = String(data?.refund_reference || data?.reference || "");
  if (/^zgr-/.test(own)) {
    const d = await db().collection("refunds").doc(own).get();
    if (d.exists) return IN_FLIGHT.includes(d.data().status) ? d : "done";
  }
  const reference = String(data?.transaction_reference || data?.transaction?.reference || "");
  if (!reference) return null;
  const all = (await db().collection("refunds").where("reference", "==", reference).limit(50).get()).docs,
    amount = Number(data?.amount),
    exact = (d) => !amount || Number(d.data().amountKobo) === amount;
  const open = all.find((d) => IN_FLIGHT.includes(d.data().status) && exact(d));
  if (open) return open;
  return all.some((d) => d.data().status === "processed" && exact(d)) ? "done" : null;
}

export async function refundFailed(data) {
  const d = await matchRefund(data);
  if (!d || d === "done") return null;
  await d.ref.update({
    status: "failed",
    error: "Paystack could not complete it.",
    failedAt: FieldValue.serverTimestamp(),
  });
  return snap(d);
}

/** A refund Paystack has completed: post it to the ledger with a credit note, once. */
export async function refundProcessed(data) {
  const doc = await matchRefund(data);
  if (doc === "done") return "unknown";
  if (!doc) {
    const reference = String(data?.transaction_reference || data?.transaction?.reference || "");
    if (reference)
      await flagIssue({
        id: `refund-unknown-${reference}-${Number(data?.amount) || 0}`,
        title: "A refund was made outside the system",
        detail: `Paystack refunded ₦${((Number(data?.amount) || 0) / 100).toLocaleString("en-NG")} on payment ${reference}. It is not in the books yet.`,
      });
    return "unknown";
  }
  const r = snap(doc),
    inv = r.invoiceId ? await db().collection("invoices").doc(r.invoiceId).get() : null;
  const total = Number(data?.amount) || r.amountKobo,
    rate = inv?.exists ? Number(inv.data().vatRate || 0) : 0;
  const net = Math.round(total / (1 + rate / 100)),
    vat = total - net,
    division = inv?.exists ? inv.data().division : r.division || "group";
  // Everything for one refund is written in one atomic commit; the journal id makes a repeat fail as a whole.
  try {
    await assertPeriodOpen();
  } catch (e) {
    // The webhook answers 500, so Paystack repeats it, and our regular check tries again. A person is told as well.
    await flagIssue({
      id: `refund-closed-${r.id}`,
      title: "A refund is waiting for the books to open",
      detail: e.message,
      division,
    });
    throw e;
  }
  const number = await nextNumber("CN"),
    cref = db().collection("creditNotes").doc(`refund-${r.id}`),
    batch = db().batch();
  addJournal(batch, {
    id: `refund-${r.id}`,
    memo: `Refund ${number}${inv?.exists ? ` (${inv.data().number})` : ""}`,
    source: { type: "refund", id: r.id, ref: number, name: r.name || null },
    lines: L.refundPaid({ division, net, vat, fromDeposit: !inv?.exists }),
    by: "Paystack",
  });
  batch.create(cref, {
    number,
    invoiceId: r.invoiceId || null,
    invoiceNumber: inv?.exists ? inv.data().number : null,
    net: L.fromMinor(net),
    vat: L.fromMinor(vat),
    total: L.fromMinor(total),
    reason: r.reason,
    refund: true,
    refundId: r.id,
    createdBy: r.requestedBy,
    createdAt: FieldValue.serverTimestamp(),
  });
  batch.update(doc.ref, {
    status: "processed",
    creditNote: number,
    error: null,
    processedAt: FieldValue.serverTimestamp(),
  });
  if (inv?.exists) batch.update(inv.ref, { refunded: FieldValue.increment(L.fromMinor(total)) });
  try {
    await batch.commit();
  } catch (e) {
    if (/already exists|ALREADY_EXISTS/i.test(e.message || "")) {
      await doc.ref.update({ status: "processed" }).catch(() => {});
      return "duplicate";
    }
    throw e;
  }
  return "ok";
}
