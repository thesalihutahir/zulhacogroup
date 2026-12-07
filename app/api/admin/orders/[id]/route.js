import { z } from "zod";
import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard, loadRequest, trackUrl } from "@/lib/api";
import { ORDER_STATUS } from "@/lib/constants";
import { sendEmail, wrap, button } from "@/lib/email";
import { audit } from "@/lib/audit";
import { wantsUpdates } from "@/lib/customers";
import { esc, naira } from "@/lib/format";

const pay = z.object({ amount: z.number().positive().max(1e10), method: z.enum(["transfer", "cash", "paystack", "other"]), reference: z.string().max(100).optional(), note: z.string().max(300).optional() });

export async function POST(req, { params }) {
  const { id } = await params;
  const od = await db().collection("orders").doc(id).get();
  if (!od.exists) return bad("Not found", 404);
  const o = snap(od), b = await readJson(req), now = Date.now();
  const r = await loadRequest(o.requestId);

  if (b?.action === "payment") {
    const g = await staffGuard("payments:record");
    if (g.error) return g.error;
    const p = pay.safeParse(b);
    if (!p.success) return bad("Check the payment details");
    await db().collection("payments").add({ orderId: id, ref: o.ref, ...p.data, recordedBy: g.staff.name || g.staff.email, at: FieldValue.serverTimestamp() });
    await od.ref.update({ paid: FieldValue.increment(p.data.amount), history: FieldValue.arrayUnion({ at: now, by: g.staff.name || g.staff.email, note: `Payment recorded: ${naira(p.data.amount)} (${p.data.method})` }) });
    await audit(g.staff, "payment.record", { id, ref: o.ref }, { amount: p.data.amount });
    return json({ ok: true });
  }

  const g = await staffGuard("orders:edit", o.division);
  if (g.error) return g.error;
  const who = g.staff.name || g.staff.email;

  if (b?.action === "status") {
    if (!(b.status in ORDER_STATUS)) return bad("Invalid status");
    await od.ref.update({ status: b.status, history: FieldValue.arrayUnion({ at: now, by: who, from: o.status, to: b.status, note: String(b.note || "").slice(0, 500), visible: b.notify !== false }) });
    if (b.notify !== false && r && (await wantsUpdates(o.customerEmail))) {
      await sendEmail({ to: o.customerEmail, event: "order.status", subject: `Update on ${o.ref}: ${ORDER_STATUS[b.status]}`, html: wrap(ORDER_STATUS[b.status], `${b.note ? `<p>${esc(b.note)}</p>` : ""}${button(trackUrl(r), "Track your order")}`) });
    }
    await audit(g.staff, "order.status", { id, ref: o.ref }, { from: o.status, to: b.status });
    return json({ ok: true });
  }
  if (b?.action === "details") {
    await od.ref.update({ dueDate: b.dueDate || null, delivery: { method: b.method === "collection" ? "collection" : "delivery", address: String(b.address || "").slice(0, 300) }, assignedTo: o.assignedTo });
    await audit(g.staff, "order.details", { id, ref: o.ref });
    return json({ ok: true });
  }
  return bad("Unknown action");
}
