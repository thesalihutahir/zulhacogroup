import { z } from "zod";
import { pushToCustomer } from "@/lib/push";
import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard, loadRequest, trackUrl } from "@/lib/api";
import { ORDER_STATUS } from "@/lib/constants";
import { sendEmail, wrap, button } from "@/lib/email";
import { audit } from "@/lib/audit";
import { wantsUpdates } from "@/lib/customers";
import { recordPayment } from "@/lib/finance";
import { esc, naira } from "@/lib/format";
import { idempotent } from "@/lib/idempotency";

const pay = z.object({
  amount: z.number().positive().max(1e10),
  method: z.enum(["transfer", "cash", "paystack", "other"]),
  reference: z.string().max(100).optional(),
  note: z.string().max(300).optional(),
  invoiceId: z.string().max(80).optional().nullable(),
});

async function handlePOST(req, { params }) {
  const { id } = await params;
  const od = await db().collection("orders").doc(id).get();
  if (!od.exists) return bad("Not found", 404);
  const o = snap(od),
    b = await readJson(req),
    now = Date.now();
  const r = await loadRequest(o.requestId);

  if (b?.action === "payment") {
    const g = await staffGuard("payments:record", o.division);
    if (g.error) return g.error;
    const p = pay.safeParse(b);
    if (!p.success) return bad("Check the payment details");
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
    await audit(g.staff, "payment.record", { id, ref: o.ref }, { amount: p.data.amount });
    return json({ ok: true });
  }

  const g = await staffGuard("orders:edit", o.division);
  if (g.error) return g.error;
  const who = g.staff.name || g.staff.email;

  if (b?.action === "status") {
    if (!(b.status in ORDER_STATUS)) return bad("Invalid status");
    await od.ref.update({
      status: b.status,
      history: FieldValue.arrayUnion({
        at: now,
        by: who,
        from: o.status,
        to: b.status,
        note: String(b.note || "").slice(0, 500),
        visible: b.notify !== false,
      }),
    });
    if (b.notify !== false && r && (await wantsUpdates(o.customerEmail))) {
      await sendEmail({
        to: o.customerEmail,
        event: "order.status",
        subject: `Update on ${o.ref}: ${ORDER_STATUS[b.status]}`,
        html: wrap(
          ORDER_STATUS[b.status],
          `${b.note ? `<p>${esc(b.note)}</p>` : ""}${button(trackUrl(r), "See your order")}`
        ),
      });
    }
    if (b.notify !== false)
      await pushToCustomer(o.customerEmail, {
        title: `${o.ref}: ${ORDER_STATUS[b.status]}`,
        body: b.status === "ready" ? "Your job is ready. Open your account to see your collection code." : b.note || "",
        href: `/account/jobs/${encodeURIComponent(o.ref)}`,
        sound: b.status === "ready" ? "success" : "notify",
      });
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
      assignedTo: o.assignedTo,
    });
    await audit(g.staff, "order.details", { id, ref: o.ref });
    return json({ ok: true });
  }
  return bad("Unknown action");
}

/** Safe to send twice (offline replays, double taps): the same Idempotency-Key gets the first answer. */
export const POST = idempotent(handlePOST, "orders.update");
