import "server-only";
import { afterPayment } from "./jobs";
import crypto from "crypto";
import { db, FieldValue, snap } from "./firebase-admin";
import { postJournal } from "./ledger";
import { flagIssue, postOrFlag } from "./money-issues";
import { recordPayment } from "./finance";
import { sendLetter } from "./email";
import { donationThanks } from "./core/email-letters.js";
import { dayOf } from "./doc-parts";
import { siteUrl } from "./api";
import * as L from "./core/ledger.js";
import { paidInFull, ourFee } from "./core/paystack-amount.js";
import { notifyCapability } from "./notify";
import { pushToCustomer } from "./push";
import { notWhileClearing } from "./clearing";
import { paystackMode, verifyTransaction } from "./paystack";

// Online payments: every try at paying (bank transfer, USSD, card) is an "attempt" with its own Paystack reference.
// Whichever route reports success first (webhook, the customer's page checking, or staff), settle() records it exactly once.

export const newReference = (kind) =>
  `${kind === "donation" ? "ZGD" : "ZGI"}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;

/** `reference`: Paystack's own, for money that arrives without a try started here; null comes back if it is on record. */
export async function createAttempt({
  kind,
  targetId,
  number = null,
  division,
  amountKobo,
  email,
  method,
  recurring = null,
  name = null,
  reference: theirs = null,
  part = false,
  extraKobo = 0,
}) {
  await notWhileClearing();
  const reference = theirs || newReference(kind),
    ref = db().collection("paymentAttempts").doc(reference);
  const rec = {
    reference,
    kind,
    targetId,
    number,
    division: division || "group",
    amountKobo,
    email,
    name,
    method,
    recurring,
    status: "pending",
    ...(part ? { part } : {}),
    ...(extraKobo ? { extraKobo } : {}),
    createdMs: Date.now(),
    createdAt: FieldValue.serverTimestamp(),
  };
  if (!theirs) await ref.set(rec);
  else
    try {
      await ref.create(rec);
    } catch (e) {
      if (/already exists|ALREADY_EXISTS/i.test(e.message || "")) return null;
      throw e;
    }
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
  await notWhileClearing();
  const a = await getAttempt(reference);
  if (!a) return "unknown";
  if (["success", "resolved"].includes(a.status)) return "duplicate";
  // Paystack's shorter messages can leave out what we asked for. Get the full record before calling an amount wrong.
  const due = a.amountKobo + (a.extraKobo || 0); // someone typing the amount themselves may send more than the bill
  if (!paidInFull(due, data) && data?.requested_amount == null) data = await verifyTransaction(reference);
  if (data.status && data.status !== "success") return "not_success";
  if (!paidInFull(due, data)) {
    const naira = (k) => `₦${((Number(k) || 0) / 100).toLocaleString("en-NG")}`;
    await db()
      .collection("paymentAttempts")
      .doc(reference)
      .update({
        status: "amount_mismatch",
        paidKobo: Number(data?.amount) || null,
        requestedKobo: Number(data?.requested_amount) || null,
        amountChecked: true,
        error: `We asked for ${naira(a.amountKobo)}; Paystack took ${naira(data?.amount)}.`,
      });
    if (a.status !== "amount_mismatch")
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
    fees = ourFee(data);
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
      // Part of what is owed does not start the job: that waits for the rest, or for a person.
      if (!duplicate && !a.part) await afterPayment(inv.data().orderId, "Paystack");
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
      if (!duplicate) await thankDonor(a);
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
  if (fees > 0)
    await postOrFlag(
      {
        id: `fee-${reference}`,
        memo: `Paystack fee ${reference}`,
        source: { type: "paystack_fee", id: reference },
        lines: L.paymentFee({ division: a.kind === "donation" ? "aid" : a.division, amount: fees }),
        by: "Paystack",
      },
      { title: `Paystack fee not in the books: ${a.number || reference}`, division: a.division }
    );
  if (a.extraKobo)
    await flagIssue({
      id: `extra-${reference}`,
      title: `${a.name || a.email || a.number} sent more than the bill`,
      detail: `${a.number} is paid. They also sent ₦${L.fromMinor(a.extraKobo).toLocaleString("en-NG")} extra. Agree with them whether to return it or use it for their next job.`,
      division: a.division,
    });
  if (data?.authorization?.reusable && a.saveCard && a.email) await saveCard(a.email, data.authorization);
  await db()
    .collection("paymentAttempts")
    .doc(reference)
    .update({ status: "success", channel, feesKobo: fees, paidAt: FieldValue.serverTimestamp(), settledBy: source });
  return duplicate ? "duplicate" : "ok";
}

// Paystack took money for these but they are not on the invoice yet: a person is looking.
const HELD = ["amount_mismatch", "needs_review"];
/** Is a payment for this invoice (or donation) being looked at? If so the customer must not be asked to pay again. */
export async function heldPayment(targetId) {
  const s = await db().collection("paymentAttempts").where("targetId", "==", targetId).get();
  return s.docs.some((d) => HELD.includes(d.data().status));
}

/** Ask Paystack about an attempt (used when the customer's page checks, and when they return). `again`: also ask about
 *  one we had written off as failed or not finished, in case the money arrived after that. */
export async function checkAttempt(reference, { again = false } = {}) {
  const a = await getAttempt(reference);
  if (!a) return { status: "unknown" };
  const ask = ["pending", "amount_mismatch", ...(again ? ["failed", "abandoned"] : [])];
  if (!ask.includes(a.status)) return { status: a.status };
  let d;
  try {
    d = await verifyTransaction(reference);
  } catch {
    return { status: a.status };
  }
  if (d.status === "success") {
    const r = await settle(reference, d, "verify");
    return { status: r === "ok" || r === "duplicate" ? "success" : r };
  }
  if (a.status !== "pending") return { status: a.status };
  if (["failed", "abandoned", "reversed"].includes(d.status) && Date.now() - a.createdMs > 2 * 60000) {
    await db().collection("paymentAttempts").doc(reference).update({ status: d.status });
    return { status: d.status };
  }
  return { status: a.status };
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
    mode: paystackMode(),
  };
  const d = await cardDoc(email).get(),
    cards = (d.exists ? d.data().cards : []).filter((c) => c.signature !== card.signature);
  await cardDoc(email).set({ cards: [card, ...cards].slice(0, 3), updatedAt: FieldValue.serverTimestamp() });
}
export async function savedCards(email) {
  const d = await cardDoc(email).get();
  // A card saved with a test key cannot be charged with a live one, and the other way round.
  return d.exists ? (d.data().cards || []).filter((c) => (c.mode || "test") === paystackMode()) : [];
}
export async function forgetCard(email, signature) {
  const d = await cardDoc(email).get();
  if (d.exists)
    await cardDoc(email).set(
      { cards: (d.data().cards || []).filter((c) => c.signature !== signature) },
      { merge: true }
    );
}

/** The donor's thank-you, with the link to their receipt: donors have no account to find it in. Never stops the payment. */
async function thankDonor(a) {
  try {
    const d = await db().collection("donations").doc(a.targetId).get(),
      x = d.data();
    if (!x?.email || !x.key) return;
    await sendLetter({
      to: x.email,
      event: "donation.thanks",
      ...donationThanks({
        name: x.name,
        amount: L.fromMinor(a.amountKobo),
        date: dayOf(Date.now()),
        number: a.targetId.toUpperCase(),
        href: `${siteUrl()}/api/papers/donation/${encodeURIComponent(a.targetId)}?k=${encodeURIComponent(x.key)}`,
      }),
    });
  } catch (e) {
    console.error("donation thank-you", e.message);
  }
}
