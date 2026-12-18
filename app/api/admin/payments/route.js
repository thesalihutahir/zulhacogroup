import { z } from "zod";
import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { can } from "@/lib/rbac";
import { audit } from "@/lib/audit";
import { postJournal } from "@/lib/ledger";
import * as L from "@/lib/core/ledger.js";
import { checkAttempt } from "@/lib/payments";
import { ps, refund, paystackOn } from "@/lib/paystack";
import { idempotent } from "@/lib/idempotency";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("check"), reference: z.string().max(80) }),
  z.object({ action: z.literal("resolve"), reference: z.string().max(80), note: z.string().min(3).max(300) }),
  z.object({
    action: z.literal("refund"),
    paymentId: z.string().max(80),
    amount: z.number().positive().max(1e10).optional(),
    reason: z.string().min(3).max(300),
  }),
  z.object({ action: z.literal("settlements") }),
  z.object({ action: z.literal("confirmSettlement"), id: z.string().max(40) }),
]);

/** Online payments desk: re-check a payment, resolve one that needs a person, refund, and reconcile Paystack settlements. */
async function handlePOST(req) {
  const g = await staffGuard("payments:view");
  if (g.error) return g.error;
  const me = g.staff,
    who = me.name || me.email;
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Check the details.");
  const b = p.data;
  if (!paystackOn()) return bad("Paystack is not configured.", 503);

  if (b.action === "check") {
    const a = await db().collection("paymentAttempts").doc(b.reference).get();
    if (!a.exists || !can(me, "payments:view", a.data().division === "group" ? null : a.data().division))
      return bad("Not found", 404);
    const r = await checkAttempt(b.reference);
    return json({ ok: true, message: `Paystack says: ${r.status}.` });
  }
  if (b.action === "resolve") {
    const a = await db().collection("paymentAttempts").doc(b.reference).get();
    if (!a.exists || a.data().status !== "needs_review") return bad("Nothing to resolve.");
    if (!can(me, "payments:record", a.data().division === "group" ? null : a.data().division))
      return bad("You cannot resolve payments for this division.", 403);
    await a.ref.update({
      status: "resolved",
      resolvedBy: who,
      resolution: b.note,
      resolvedAt: FieldValue.serverTimestamp(),
    });
    await audit(me, "payment.resolve", { id: b.reference }, { note: b.note });
    return json({ ok: true, message: "Marked as resolved." });
  }
  if (b.action === "refund") {
    const pd = await db().collection("payments").doc(b.paymentId).get();
    if (!pd.exists) return bad("Payment not found", 404);
    const pay = snap(pd),
      order = await db().collection("orders").doc(pay.orderId).get(),
      division = order.exists ? order.data().division : null;
    if (!can(me, "payments:refund", division)) return bad("You cannot issue refunds for this division.", 403);
    if (pay.method !== "paystack" || !pay.reference)
      return bad(
        "Only online (Paystack) payments can be refunded from here. Refund cash or transfers by bank and record a credit note."
      );
    const prior = (await db().collection("refunds").where("paymentId", "==", b.paymentId).get()).docs
      .map(snap)
      .filter((r) => r.status !== "failed")
      .reduce((s, r) => s + r.amountKobo, 0);
    const max = L.toMinor(pay.amount) - prior,
      amountKobo = b.amount ? L.toMinor(b.amount) : max;
    if (amountKobo <= 0 || amountKobo > max)
      return bad(`You can refund up to ₦${(max / 100).toLocaleString("en-NG")} on this payment.`);
    const ref = db().collection("refunds").doc();
    await ref.set({
      paymentId: b.paymentId,
      reference: pay.reference,
      invoiceId: pay.invoiceId || null,
      orderId: pay.orderId,
      division,
      amountKobo,
      reason: b.reason,
      status: "pending",
      requestedBy: who,
      createdAt: FieldValue.serverTimestamp(),
    });
    try {
      await refund({ reference: pay.reference, amountKobo, note: b.reason });
    } catch (e) {
      await ref.update({ status: "failed", error: String(e.message).slice(0, 200) });
      return bad(`Paystack refused the refund: ${e.message}`, 502);
    }
    await audit(
      me,
      "payment.refund",
      { id: b.paymentId, ref: pay.reference },
      { amount: amountKobo / 100, reason: b.reason }
    );
    return json({
      ok: true,
      message: "Refund requested. It is posted to the books with a credit note once Paystack completes it.",
    });
  }
  // Settlements: Paystack pays its balance into the bank. Each one is confirmed by a person before it reaches the ledger.
  if (!can(me, "finance:journals_post"))
    return bad("Only finance staff who post journals can reconcile settlements.", 403);
  if (b.action === "settlements") {
    const j = await ps("/settlement?perPage=50");
    let n = 0;
    for (const s of j.data || []) {
      const ref = db().collection("paystackSettlements").doc(String(s.id)),
        ex = await ref.get();
      const row = {
        id: String(s.id),
        status: s.status,
        amountKobo: Number(s.effective_amount ?? s.total_amount) || 0,
        feesKobo: Number(s.total_fees) || 0,
        processedKobo: Number(s.total_processed) || 0,
        date: s.settlement_date || s.createdAt || null,
      };
      if (!ex.exists) {
        await ref.set({ ...row, confirmed: false, fetchedAt: FieldValue.serverTimestamp() });
        n++;
      } else if (!ex.data().confirmed) await ref.set(row, { merge: true });
    }
    return json({ ok: true, message: n ? `${n} new settlement${n > 1 ? "s" : ""} found.` : "No new settlements." });
  }
  if (b.action === "confirmSettlement") {
    const ref = db().collection("paystackSettlements").doc(b.id),
      d = await ref.get();
    if (!d.exists) return bad("Not found", 404);
    const s = d.data();
    if (s.confirmed) return bad("Already confirmed.");
    if (s.status !== "success") return bad("Only completed settlements can be confirmed.");
    await postJournal({
      id: `settlement-${b.id}`,
      date: s.date ? Date.parse(s.date) : Date.now(),
      memo: `Paystack settlement ${b.id} to bank`,
      source: { type: "settlement", id: b.id },
      lines: L.settlementReceived({ amount: s.amountKobo }),
      by: who,
    });
    await ref.update({ confirmed: true, confirmedBy: who, confirmedAt: FieldValue.serverTimestamp() });
    await audit(me, "settlement.confirm", { id: b.id }, { amount: s.amountKobo / 100 });
    return json({ ok: true, message: "Settlement recorded: Paystack clearing moved to bank." });
  }
  return bad("Unknown action");
}
export const POST = idempotent(handlePOST, "payments");
