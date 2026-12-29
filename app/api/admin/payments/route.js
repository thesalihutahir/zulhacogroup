import { koboText } from "@/lib/format";
import { z } from "zod";
import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { can } from "@/lib/rbac";
import { audit } from "@/lib/audit";
import { postJournal } from "@/lib/ledger";
import * as L from "@/lib/core/ledger.js";
import { checkAttempt } from "@/lib/payments";
import { ps, paystackOn } from "@/lib/paystack";
import { requestRefund, sendRefund, approveRefund, declineRefund, checkRefund, seesRefund } from "@/lib/refunds";
import { retryIssue, closeIssue } from "@/lib/money-issues";
import { notifyDirectors } from "@/lib/notify";
import { idempotent } from "@/lib/idempotency";

/** Who is asking, proved again (lib/prove.js): the CEO or CFO refunding alone. */
const proof = { idToken: z.string().max(5000).optional(), phoneKey: z.string().max(200).optional() };
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("check"), reference: z.string().max(80) }),
  z.object({ action: z.literal("resolve"), reference: z.string().max(80), note: z.string().min(3).max(300) }),
  z.object({
    action: z.literal("refund"),
    paymentId: z.string().max(80),
    amount: z.number().positive().max(1e10).optional(),
    reason: z.string().min(3).max(300),
  }),
  z.object({
    action: z.literal("refund.send"),
    paymentId: z.string().max(80),
    amount: z.number().positive().max(1e10),
    reason: z.string().min(3).max(300),
    ...proof,
  }),
  z.object({ action: z.literal("refund.approve"), id: z.string().max(80), ...proof }),
  z.object({ action: z.literal("refund.decline"), id: z.string().max(80), note: z.string().max(300).optional() }),
  z.object({ action: z.literal("refund.check"), id: z.string().max(80) }),
  z.object({ action: z.literal("issue.retry"), id: z.string().max(200) }),
  z.object({ action: z.literal("issue.close"), id: z.string().max(200), note: z.string().min(3).max(300) }),
  z.object({ action: z.literal("confirmSettlement"), id: z.string().max(40) }),
]);

const SAYS = {
  success: "Paid, and it is in our books.",
  failed: "Paystack says it failed. No money came in.",
  abandoned: "The customer did not finish paying.",
  mismatch: "The amount is different from what we asked for. Someone must look into it.",
  review: "The money came in but could not be put on the job. Someone must look into it.",
};

/** Online payments desk: re-check a payment, resolve one that needs a person, refund, and reconcile Paystack settlements. */
async function handlePOST(req) {
  const g = await staffGuard("payments:view");
  if (g.error) return g.error;
  const me = g.staff,
    who = me.name || me.email;
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Check the details.");
  const b = p.data;
  if (!paystackOn() && !b.action.startsWith("issue.")) return bad("Paystack is not configured.", 503);

  if (b.action === "check") {
    const a = await db().collection("paymentAttempts").doc(b.reference).get();
    if (!a.exists || !can(me, "payments:view", a.data().division === "group" ? null : a.data().division))
      return bad("Not found", 404);
    const r = await checkAttempt(b.reference, { again: true });
    return json({ ok: true, message: SAYS[r.status] || "Paystack is still waiting for this payment." });
  }
  if (b.action === "resolve") {
    const a = await db().collection("paymentAttempts").doc(b.reference).get();
    if (!a.exists || !["needs_review", "amount_mismatch"].includes(a.data().status)) return bad("Nothing to resolve.");
    if (!can(me, "payments:record", a.data().division === "group" ? null : a.data().division))
      return bad("You cannot resolve payments for this division.", 403);
    await a.ref.update({
      status: "resolved",
      resolvedBy: who,
      resolution: b.note,
      resolvedAt: FieldValue.serverTimestamp(),
    });
    await audit(me, "payment.resolve", { id: b.reference }, { note: b.note });
    return json({ ok: true, message: "Marked as sorted." });
  }
  if (b.action === "refund") {
    let r;
    try {
      r = await requestRefund({ staff: me, paymentId: b.paymentId, amount: b.amount, reason: b.reason });
    } catch (e) {
      return bad(e.message);
    }
    const note = {
      title: `Refund to approve: ${koboText(r.amountKobo)}`,
      body: `${who}: ${b.reason}`,
      href: "/admin/finance/payments",
      type: "approval",
    };
    await notifyDirectors(note, { excludeUid: me.uid });
    await audit(
      me,
      "payment.refund_ask",
      { id: b.paymentId, ref: r.ref },
      { amount: r.amountKobo / 100, reason: b.reason }
    );
    return json({ ok: true, message: "Asked for approval. No money moves before that." });
  }
  if (b.action === "refund.approve" || b.action === "refund.send") {
    let r;
    try {
      r =
        b.action === "refund.send"
          ? await sendRefund({ staff: me, paymentId: b.paymentId, amount: b.amount, reason: b.reason, proof: b })
          : await approveRefund({ staff: me, id: b.id, proof: b });
    } catch (e) {
      return json({ error: e.message, code: e.code || null }, e.status || (b.action === "refund.send" ? 400 : 403));
    }
    await audit(
      me,
      r.requestedByUid === me.uid ? "payment.refund_alone" : "payment.refund",
      { id: r.paymentId, ref: r.orderRef || r.reference },
      { amount: r.amountKobo / 100, reason: r.reason, status: r.status }
    );
    if (r.status === "failed") return bad(`Paystack refused the refund: ${r.error}`, 502);
    return json({
      ok: true,
      message:
        r.status === "unconfirmed"
          ? "Paystack has not answered yet, so the money may or may not have moved. Use Check in a few minutes; do not refund again."
          : "Sent to Paystack. It is posted to the books with a credit note once Paystack completes it.",
    });
  }
  if (b.action === "refund.decline") {
    try {
      const r = await declineRefund({ staff: me, id: b.id, note: b.note });
      await audit(
        me,
        "payment.refund_decline",
        { id: r.paymentId, ref: r.orderRef || r.reference },
        { amount: r.amountKobo / 100 }
      );
    } catch (e) {
      return bad(e.message, 403);
    }
    return json({ ok: true, message: "Refund declined. No money moved." });
  }
  if (b.action === "refund.check") {
    const d = await db().collection("refunds").doc(b.id).get();
    if (!d.exists || !seesRefund(me, d.data().division)) return bad("Not found", 404);
    try {
      const st = await checkRefund(b.id);
      const say = {
        processed: "Paystack has completed the refund.",
        failed: "The refund did not go through. No money moved.",
        pending: "Paystack has the refund and is working on it.",
      };
      return json({ ok: true, message: say[st] || "No answer from Paystack yet. Try again in a few minutes." });
    } catch (e) {
      return bad(`Could not check: ${e.message}`, 502);
    }
  }
  if (b.action === "issue.retry" || b.action === "issue.close") {
    if (!can(me, "finance:journals_post")) return bad("Only finance staff who post to the books can do this.", 403);
    try {
      if (b.action === "issue.retry") await retryIssue(b.id, who);
      else if (!(await closeIssue(b.id, who, b.note))) return bad("This has already been dealt with.");
    } catch (e) {
      return bad(e.message);
    }
    await audit(
      me,
      b.action === "issue.retry" ? "money.issue_post" : "money.issue_close",
      { id: b.id },
      { note: b.note }
    );
    return json({ ok: true, message: b.action === "issue.retry" ? "Posted to the books." : "Closed with your note." });
  }
  // Settlements: Paystack pays its balance into the bank. Each one is confirmed by a person before it reaches the ledger.
  if (!can(me, "finance:journals_post"))
    return bad("Only finance staff who post journals can reconcile settlements.", 403);
  if (b.action === "confirmSettlement") {
    const ref = db().collection("paystackSettlements").doc(b.id),
      d = await ref.get();
    if (d.exists && d.data().confirmed) return bad("Already confirmed.");
    // The amount and the status come from Paystack at this moment, never from the page.
    let row;
    try {
      row = ((await ps("/settlement?perPage=100")).data || []).find((s) => String(s.id) === b.id);
    } catch (e) {
      return bad(`Paystack did not answer: ${e.message}`, 502);
    }
    if (!row) return bad("Paystack has no payout with this number.", 404);
    if (row.status !== "success") return bad("Paystack has not finished this payout yet.");
    const s = {
      id: b.id,
      status: row.status,
      amountKobo: Number(row.effective_amount ?? row.total_amount) || 0,
      feesKobo: Number(row.total_fees) || 0,
      processedKobo: Number(row.total_processed) || 0,
      date: row.settlement_date || row.createdAt || null,
    };
    if (!(s.amountKobo > 0)) return bad("This payout has no amount.");
    await postJournal({
      id: `settlement-${b.id}`,
      date: s.date ? Date.parse(s.date) : Date.now(),
      memo: `Paystack settlement ${b.id} to bank`,
      source: { type: "settlement", id: b.id },
      lines: L.settlementReceived({ amount: s.amountKobo }),
      by: who,
    });
    await ref.set({ ...s, confirmed: true, confirmedBy: who, confirmedAt: FieldValue.serverTimestamp() });
    await audit(me, "settlement.confirm", { id: b.id }, { amount: s.amountKobo / 100 });
    return json({ ok: true, message: "Our books now show this money in the bank." });
  }
  return bad("Unknown action");
}
export const POST = idempotent(handlePOST, "payments");
