import crypto from "crypto";
import { db, FieldValue } from "@/lib/firebase-admin";

// Paystack calls this URL after a payment. Set it in your Paystack dashboard: https://YOURDOMAIN/api/paystack/webhook
export async function POST(req) {
  const raw = await req.text();
  const key = process.env.PAYSTACK_SECRET_KEY;
  const sig = req.headers.get("x-paystack-signature") || "";
  if (!key) return new Response("not configured", { status: 503 });
  const expected = crypto.createHmac("sha512", key).update(raw).digest("hex");
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return new Response("bad signature", { status: 401 });
  const evt = JSON.parse(raw);
  if (evt.event === "charge.success") {
    const ref = evt.data?.reference;
    const d = ref ? await db().collection("donations").doc(ref).get() : null;
    if (d?.exists && Math.round(d.data().amount * 100) === evt.data.amount) {
      await d.ref.update({ status: "success", paidAt: FieldValue.serverTimestamp(), channel: evt.data.channel || null });
    } else if (d?.exists) {
      await d.ref.update({ status: "amount_mismatch" });
    }
  }
  return new Response("ok");
}
