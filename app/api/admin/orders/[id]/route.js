import { z } from "zod";
import { db, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { ORDER_STATUS } from "@/lib/constants";
import { audit } from "@/lib/audit";
import { recordPayment, paymentWithReference } from "@/lib/finance";
import { idempotent } from "@/lib/idempotency";
import { sigOk } from "@/lib/verify";
import { afterPayment, moveOrder, sendProof, markReady, closeJob } from "@/lib/jobs";

/** Money people receive by hand. Paystack payments record themselves, so they are never typed in here. */
const pay = z.object({
  amount: z.number().positive().max(1e10),
  method: z.enum(["transfer", "jaiz", "cash"]),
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
    const g = await staffGuard("payments:record", o.division);
    if (g.error) return g.error;
    const p = pay.safeParse(b);
    if (!p.success)
      return bad(
        ["paystack", "other"].includes(b.method)
          ? "Choose the account the money came into: Moniepoint, Jaiz or cash. Online payments are recorded by themselves."
          : "Check the payment details"
      );
    if (p.data.method !== "cash") {
      if (!String(p.data.reference || "").trim())
        return bad("Write the bank reference from the alert, so Finance can match it to the statement.");
      const twin = p.data.sameReference ? null : await paymentWithReference(p.data.reference);
      if (twin)
        return bad(
          `This reference is already on a payment of ₦${Number(twin.amount).toLocaleString("en-NG")} for ${twin.ref}. Check it is not the same payment.`,
          409
        );
    }
    try {
      await recordPayment({
        staff: g.staff,
        orderId: id,
        invoiceId: p.data.invoiceId || null,
        amount: p.data.amount,
        method: p.data.method,
        reference: p.data.reference,
        note: p.data.note,
      });
    } catch (e) {
      return bad(e.message);
    }
    await afterPayment(id, g.staff.name || g.staff.email);
    await audit(g.staff, "payment.record", { id, ref: o.ref }, { amount: p.data.amount, method: p.data.method });
    return json({ ok: true });
  }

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
  if (b?.action === "close") {
    // Handed over: staff scan the client's code or type it (deliveries far away: the client confirms instead).
    const code = String(b.code || "")
      .replace(/.*·/, "")
      .trim()
      .toUpperCase();
    if (!code) return bad("Enter the client's collection code.");
    const how = b.how === "scan" ? "scan" : "code";
    if (!sigOk("o", o.ref, code)) return bad("That code does not match this job. Check it and try again.");
    let r;
    try {
      r = await closeJob(o, { by: who, how });
    } catch (e) {
      return bad(e.message);
    }
    await audit(g.staff, "order.close", { id, ref: o.ref }, { how, owed: r.owed });
    return json({ ok: true, owed: r.owed });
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

/** Safe to send twice (offline replays, double taps): the same Idempotency-Key gets the first answer. */
export const POST = idempotent(handlePOST, "orders.update");
