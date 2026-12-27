import { z } from "zod";
import { db, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard, staffGuardAny } from "@/lib/api";
import { ORDER_STATUS } from "@/lib/constants";
import { audit } from "@/lib/audit";
import { recordPayment, referenceKey } from "@/lib/finance";
import { takePayment, referenceUsed, phoneMatches, orderForCode } from "@/lib/counter";
import { NO_CODE_REASONS } from "@/lib/core/counter.js";
import { idempotent } from "@/lib/idempotency";
import { sigOk } from "@/lib/verify";
import { afterPayment, moveOrder, sendProof, markReady, closeJob } from "@/lib/jobs";

/** Money people receive by hand. Paystack payments record themselves, so they are never typed in here. */
const pay = z.object({
  amount: z.number().positive().max(1e10),
  method: z.enum(["transfer", "jaiz", "pos", "cash"]),
  reference: z.string().max(100).optional(),
  note: z.string().max(300).optional(),
  invoiceId: z.string().max(80).optional().nullable(),
  sameReference: z.boolean().optional(),
});

/**
 * One job's order. The usual path needs only these buttons: send_proof, ready, close (scan or typed code).
 * Payments move the job by themselves. "status" stays for the rare cases (on hold, cancelled, going back a step).
 */
async function handlePOST(req, { params }) {
  const { id } = await params;
  const od = await db().collection("orders").doc(id).get();
  if (!od.exists) return bad("Not found", 404);
  const o = snap(od),
    b = await readJson(req);

  if (b?.action === "payment") {
    const g = await staffGuardAny(["payments:take", "payments:record"], o.division);
    if (g.error) return g.error;
    const p = pay.safeParse(b);
    if (!p.success)
      return bad(
        ["paystack", "other"].includes(b.method)
          ? "Choose the account the money came into: Moniepoint, Jaiz or cash. Online payments are recorded by themselves."
          : "Check the payment details"
      );
    const bank = p.data.method !== "cash";
    if (bank && !referenceKey(p.data.reference))
      return bad("Write the bank reference from the alert, so Finance can match it to the statement.");
    let receipt = null;
    try {
      // With an invoice chosen (Finance), exactly that one is paid. Without one (the front desk), the server decides.
      if (p.data.invoiceId)
        await recordPayment({
          staff: g.staff,
          orderId: id,
          invoiceId: p.data.invoiceId,
          amount: p.data.amount,
          method: p.data.method,
          reference: p.data.reference,
          note: p.data.note,
          onceOnly: bank && !p.data.sameReference,
        });
      else receipt = await takePayment({ ...p.data, staff: g.staff, orderId: id });
    } catch (e) {
      if (e.code === "part_saved") await afterPayment(id, g.staff.name || g.staff.email);
      return json({ error: e.message, code: e.code || null }, e.code === "reference_used" ? 409 : 400);
    }
    await afterPayment(id, g.staff.name || g.staff.email);
    await audit(
      g.staff,
      "payment.record",
      { id, ref: o.ref },
      { amount: p.data.amount, method: p.data.method, ...(p.data.sameReference ? { sameReference: true } : {}) }
    );
    return json({ ok: true, receipt });
  }
  if (b?.action === "reference") {
    const g = await staffGuardAny(["payments:take", "payments:record"], o.division);
    if (g.error) return g.error;
    return json({ ok: true, used: await referenceUsed(b.reference) });
  }
  if (b?.action === "close") return close(o, b);

  const g = await staffGuard("orders:edit", o.division);
  if (g.error) return g.error;
  const who = g.staff.name || g.staff.email;

  if (b?.action === "send_proof") {
    try {
      await sendProof(o, { by: who, note: String(b.note || "").slice(0, 500) });
    } catch (e) {
      return bad(e.message);
    }
    await audit(g.staff, "order.proof", { id, ref: o.ref });
    return json({ ok: true });
  }
  if (b?.action === "start_production") {
    if (!["confirmed", "awaiting_specs", "proof_sent", "proof_approved"].includes(o.status))
      return bad("This job is not in Design.");
    await moveOrder(o, "in_production", { by: who, note: String(b.note || "").slice(0, 500) });
    await audit(g.staff, "order.status", { id, ref: o.ref }, { from: o.status, to: "in_production" });
    return json({ ok: true });
  }
  if (b?.action === "ready") {
    let inv;
    try {
      inv = await markReady(o, g.staff);
    } catch (e) {
      return bad(e.message);
    }
    await audit(g.staff, "order.ready", { id, ref: o.ref }, { balanceInvoice: inv?.number || null });
    return json({ ok: true, invoice: inv?.number || null });
  }
  if (b?.action === "status") {
    if (!(b.status in ORDER_STATUS)) return bad("Invalid status");
    await moveOrder(o, b.status, { by: who, note: b.note, notify: b.notify !== false });
    await audit(g.staff, "order.status", { id, ref: o.ref }, { from: o.status, to: b.status });
    return json({ ok: true });
  }
  if (b?.action === "details") {
    await od.ref.update({
      dueDate: b.dueDate || null,
      delivery: {
        method: b.method === "collection" ? "collection" : "delivery",
        address: String(b.address || "").slice(0, 300),
      },
    });
    await audit(g.staff, "order.details", { id, ref: o.ref });
    return json({ ok: true });
  }
  return bad("Unknown action");
}

/**
 * The handover: scanned or typed code, or (when the client has none) the full phone number on the job with a reason.
 * The front desk may do this without the wider right to move jobs between steps.
 */
async function close(o, b) {
  const g = await staffGuardAny(["orders:handover", "orders:edit"], o.division);
  if (g.error) return g.error;
  let how,
    note = "";
  if (b.how === "phone") {
    if (!NO_CODE_REASONS.includes(b.reason)) return bad("Say why there is no code.");
    if (!phoneMatches(o, b.phone)) return bad("That number does not match the one on the job. Ask for it again.");
    how = "phone";
    note = b.reason;
  } else {
    // A receipt's own code counts too: it was printed for this job.
    const code = String(b.code || "")
      .replace(/.*·/, "")
      .replace(/\s/g, "")
      .toUpperCase();
    if (!code) return bad("Enter the client's collection code.");
    how = b.how === "scan" ? "scan" : "code";
    const receipt = b.receipt ? await orderForCode({ kind: "r", key: String(b.receipt), sig: code }) : null;
    if (!sigOk("o", o.ref, code) && receipt?.id !== o.id)
      return bad("That code does not match this job. Check it and try again.");
  }
  let r;
  try {
    r = await closeJob(o, { by: g.staff.name || g.staff.email, how, note });
  } catch (e) {
    return bad(e.message);
  }
  await audit(
    g.staff,
    "order.close",
    { id: o.id, ref: o.ref },
    { how, owed: r.owed, ...(note ? { reason: note } : {}) }
  );
  return json({ ok: true, owed: r.owed });
}

/** Safe to send twice (offline replays, double taps): the same Idempotency-Key gets the first answer. */
export const POST = idempotent(handlePOST, "orders.update");
