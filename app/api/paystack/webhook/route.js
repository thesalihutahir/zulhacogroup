import crypto from "crypto";
import { db, FieldValue } from "@/lib/firebase-admin";
import { confirmInvoicePayment } from "@/lib/finance";
import { handleTransferEvent } from "@/lib/payroll";
import { postJournal } from "@/lib/ledger";
import { donationReceived, toMinor } from "@/lib/core/ledger.js";

// Paystack calls this URL after a payment. Set it in your Paystack dashboard: https://YOURDOMAIN/api/paystack/webhook
export async function POST(req) {
  const raw = await req.text();
  const key = process.env.PAYSTACK_SECRET_KEY;
  const sig = req.headers.get("x-paystack-signature") || "";
  if (!key) return new Response("not configured", { status: 503 });
  const expected = crypto.createHmac("sha512", key).update(raw).digest("hex");
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return new Response("bad signature", { status: 401 });
  const evt = JSON.parse(raw);
  if (evt.event?.startsWith("transfer.")) {
    try { await handleTransferEvent(evt.event, evt.data); } catch (e) { console.error("transfer event", e.message); return new Response("retry", { status: 500 }); }
    return new Response("ok");
  }
  if (evt.event === "charge.success") {
    const ref = evt.data?.reference;
    if (ref && ref.startsWith("ZGI-")) { try { await confirmInvoicePayment(ref, evt.data.amount, evt.data.channel); } catch (e) { console.error("invoice payment", e.message); return new Response("retry", { status: 500 }); } return new Response("ok"); }
    const d = ref ? await db().collection("donations").doc(ref).get() : null;
    if (d?.exists && Math.round(d.data().amount * 100) === evt.data.amount) {
      await d.ref.update({ status: "success", paidAt: FieldValue.serverTimestamp(), channel: evt.data.channel || null });
      try { await postJournal({ id: `donation-${ref}`, memo: `Donation ${ref}`, source: { type: "donation", id: ref, ref }, lines: donationReceived({ amount: toMinor(d.data().amount) }), by: "Paystack" }); } catch (e) { console.error("donation journal", e.message); }
    } else if (d?.exists) {
      await d.ref.update({ status: "amount_mismatch" });
    }
  }
  return new Response("ok");
}
