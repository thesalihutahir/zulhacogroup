import "server-only";
import { afterPayment } from "./jobs";
import crypto from "crypto";
import { db, FieldValue, snap } from "./firebase-admin";
import { postJournal, addJournal, assertPeriodOpen } from "./ledger";
import { recordPayment, nextNumber } from "./finance";
import * as L from "./core/ledger.js";
import { notifyCapability } from "./notify";
import { pushToCustomer } from "./push";
import { verifyTransaction } from "./paystack";

// Online payments: every try at paying (bank transfer, USSD, card) is an "attempt" with its own Paystack reference.
// Whichever route reports success first (webhook, the customer's page checking, or staff), settle() records it exactly once.

export const newReference = (kind) =>
  `${kind === "donation" ? "ZGD" : "ZGI"}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;

export async function createAttempt({
  kind,
  targetId,
  number = null,
  division,
  amountKobo,
  email,
  method,
  recurring = null,
}) {
  const reference = newReference(kind);
  await db()
    .collection("paymentAttempts")
    .doc(reference)
    .set({
      reference,
      kind,
      targetId,
      number,
      division: division || "group",
      amountKobo,
      email,
      method,
      recurring,
      status: "pending",
      createdMs: Date.now(),
      createdAt: FieldValue.serverTimestamp(),
    });
  return reference;
}
export async function getAttempt(reference) {
  const d = await db()
    .collection("paymentAttempts")
    .doc(String(reference || ""))
    .get();
  return d.exists ? snap(d) : null;
}

/**
 * Record a successful Paystack charge once. `data` is Paystack's transaction object (from the webhook or verify).
 * Returns "ok", "duplicate", "unknown", "mismatch" or "not_success".
 */
export async function settle(reference, data, source = "webhook") {
  if (data?.status && data.status !== "success") return "not_success";
  const a = await getAttempt(reference);
  if (!a) return "unknown";
  if (a.status === "success") return "duplicate";
  if (Number(data?.amount) !== Number(a.amountKobo) || (data?.currency && data.currency !== "NGN")) {
    await db()
      .collection("paymentAttempts")
      .doc(reference)
      .update({ status: "amount_mismatch", paidKobo: Number(data?.amount) || null });
    await notifyCapability("payments:view", a.division === "group" ? null : a.division, {
      title: `Online payment needs checking: ${a.number || reference}`,
      body: "Paystack reported a different amount from the one requested.",
      href: "/admin/finance/payments",
      type: "alert",
    });
    return "mismatch";
  }
  // Exactly-once without a separate marker: the payment (or the donation journal) has an id built from the Paystack
  // reference, so a second run, a crash and retry, or two routes at the same moment cannot record it twice.
  // Re-running settle() after a crash finishes the job instead of leaving the attempt stuck.
  const channel = data?.channel || a.method,
    fees = Number(data?.fees) || 0;
  let duplicate = false;
  try {
    if (a.kind === "invoice") {
      const inv = await db().collection("invoices").doc(a.targetId).get();
      try {
        await recordPayment({
          staff: { name: "Paystack" },
          orderId: inv.data().orderId,
          invoiceId: a.targetId,
          amount: L.fromMinor(a.amountKobo),
          method: "paystack",
          reference,
          note: `Online (${channel})`,
          paymentId: `ps-${reference}`,
        });
      } catch (e) {
        if (e.code !== "duplicate") throw e;
        duplicate = true;
      }
      if (!duplicate) await afterPayment(inv.data().orderId, "Paystack");
      if (!duplicate)
        await pushToCustomer(a.email, {
          title: "Payment received. Thank you",
          body: `${L.fromMinor(a.amountKobo).toLocaleString("en-NG", { style: "currency", currency: "NGN" })} for ${a.number}. Your receipt is ready.`,
          href: inv.data().ref ? `/account/jobs/${encodeURIComponent(inv.data().ref)}` : "/account",
          sound: "payment",
        });
    } else if (a.kind === "donation") {
      const before = await db().collection("journals").doc(`donation-${reference}`).get();
      duplicate = before.exists;
      await postJournal({
        id: `donation-${reference}`,
        memo: `Donation ${a.targetId}`,
        source: { type: "donation", id: a.targetId, ref: reference },
        lines: L.donationReceived({ amount: a.amountKobo }),
        by: "Paystack",
      });
      await db()
        .collection("donations")
        .doc(a.targetId)
        .update({
          status: "success",
          paidAt: FieldValue.serverTimestamp(),
          channel,
          reference,
          subscription: data?.subscription?.subscription_code || null,
        });
    }
  } catch (e) {
    // The money arrived but could not be applied (for example the invoice was paid another way meanwhile). A person decides.
    await db()
      .collection("paymentAttempts")
      .doc(reference)
      .update({ status: "needs_review", error: String(e.message).slice(0, 300), channel, feesKobo: fees });
    await notifyCapability("payments:record", a.division === "group" ? null : a.division, {
      title: `Online payment received but not applied: ${a.number || reference}`,
      body: String(e.message).slice(0, 200),
      href: "/admin/finance/payments",
      type: "alert",
    });
    return "review";
  }
  if (fees > 0) {
    try {
      await postJournal({
        id: `fee-${reference}`,
        memo: `Paystack fee ${reference}`,
        source: { type: "paystack_fee", id: reference },
        lines: L.paymentFee({ division: a.kind === "donation" ? "aid" : a.division, amount: fees }),
        by: "Paystack",
      });
    } catch (e) {
      console.error("fee journal", e.message);
    }
  }
  if (data?.authorization?.reusable && a.saveCard && a.email) await saveCard(a.email, data.authorization);
  await db()
    .collection("paymentAttempts")
    .doc(reference)
    .update({ status: "success", channel, feesKobo: fees, paidAt: FieldValue.serverTimestamp(), settledBy: source });
  return duplicate ? "duplicate" : "ok";
}

/** Ask Paystack about an attempt (used when the customer's page checks, and when they return). */
export async function checkAttempt(reference) {
  const a = await getAttempt(reference);
  if (!a) return { status: "unknown" };
  if (a.status !== "pending") return { status: a.status };
  let d;
  try {
    d = await verifyTransaction(reference);
  } catch {
    return { status: "pending" };
  }
  if (d.status === "success") {
    const r = await settle(reference, d, "verify");
    return { status: r === "ok" || r === "duplicate" ? "success" : r };
  }
  if (["failed", "abandoned", "reversed"].includes(d.status) && Date.now() - a.createdMs > 2 * 60000) {
    await db().collection("paymentAttempts").doc(reference).update({ status: d.status });
    return { status: d.status };
  }
  return { status: "pending" };
}

// Saved cards: kept only when the customer ticks "save this card" and only Paystack's reusable token (never card numbers).
const cardDoc = (email) =>
  db()
    .collection("savedCards")
    .doc(crypto.createHash("sha256").update(String(email).toLowerCase()).digest("hex").slice(0, 40));
async function saveCard(email, auth) {
  const card = {
    code: auth.authorization_code,
    last4: auth.last4,
    brand: auth.card_type || auth.brand || "Card",
    exp: `${auth.exp_month}/${String(auth.exp_year).slice(-2)}`,
    signature: auth.signature || auth.authorization_code,
  };
  const d = await cardDoc(email).get(),
    cards = (d.exists ? d.data().cards : []).filter((c) => c.signature !== card.signature);
  await cardDoc(email).set({ cards: [card, ...cards].slice(0, 3), updatedAt: FieldValue.serverTimestamp() });
}
export async function savedCards(email) {
  const d = await cardDoc(email).get();
  return d.exists ? d.data().cards || [] : [];
}
export async function forgetCard(email, signature) {
  const d = await cardDoc(email).get();
  if (d.exists)
    await cardDoc(email).set(
      { cards: (d.data().cards || []).filter((c) => c.signature !== signature) },
      { merge: true }
    );
}

/** A refund Paystack has completed: post it to the ledger with a credit note, once. */
export async function refundProcessed(data) {
  const s = await db()
    .collection("refunds")
    .where("reference", "==", String(data?.transaction_reference || data?.transaction?.reference || ""))
    .where("status", "==", "pending")
    .limit(1)
    .get();
  if (s.empty) return "unknown";
  const r = snap(s.docs[0]),
    inv = r.invoiceId ? await db().collection("invoices").doc(r.invoiceId).get() : null;
  const total = Number(data?.amount) || r.amountKobo,
    rate = inv?.exists ? Number(inv.data().vatRate || 0) : 0;
  const net = Math.round(total / (1 + rate / 100)),
    vat = total - net,
    division = inv?.exists ? inv.data().division : "group";
  // Everything for one refund is written in one atomic commit; the journal id makes a repeat fail as a whole.
  await assertPeriodOpen();
  const number = await nextNumber("CN"),
    cref = db().collection("creditNotes").doc(`refund-${r.id}`),
    batch = db().batch();
  addJournal(batch, {
    id: `refund-${r.id}`,
    memo: `Refund ${number}${inv?.exists ? ` (${inv.data().number})` : ""}`,
    source: { type: "refund", id: r.id, ref: number },
    lines: L.refundPaid({ division, net, vat }),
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
  batch.update(s.docs[0].ref, { status: "processed", creditNote: number, processedAt: FieldValue.serverTimestamp() });
  if (inv?.exists) batch.update(inv.ref, { refunded: FieldValue.increment(L.fromMinor(total)) });
  try {
    await batch.commit();
  } catch (e) {
    if (/already exists|ALREADY_EXISTS/i.test(e.message || "")) {
      await s.docs[0].ref.update({ status: "processed" }).catch(() => {});
      return "duplicate";
    }
    throw e;
  }
  return "ok";
}
