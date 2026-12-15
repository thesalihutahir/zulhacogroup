import crypto from "crypto";
import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, limited, siteUrl, customerAuth, loadRequest, sameOrigin } from "@/lib/api";
import { outstandingMinor } from "@/lib/core/invoice.js";
import { fromMinor } from "@/lib/core/ledger.js";

// Customer pays an invoice online (Paystack). Confirmation arrives through the webhook.
export async function POST(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  if (limited(req, "invpay", 8, 10 * 60000)) return bad("Too many attempts.", 429);
  if (!process.env.PAYSTACK_SECRET_KEY) return bad("Online payment is not available yet. Please pay by bank transfer.", 503);
  const b = await readJson(req);
  const s = await db().collection("invoices").where("number", "==", String(b?.number || "")).limit(1).get();
  if (s.empty) return bad("Invoice not found", 404);
  const inv = snap(s.docs[0]), r = await loadRequest(inv.requestId);
  if (!r || !(await customerAuth(req, r, b.k))) return bad("Not authorised", 403);
  const out = outstandingMinor(inv);
  if (!["issued", "part_paid"].includes(inv.status) || out <= 0) return bad("This invoice has nothing left to pay.");
  const reference = `ZGI-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`, amount = fromMinor(out);
  const email = inv.customerEmail || r.customerEmail;
  if (!email) return bad("This invoice has no email address on file for the receipt.");
  const res = await fetch("https://api.paystack.co/transaction/initialize", { method: "POST", headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ email, amount: out, reference, currency: "NGN", callback_url: `${siteUrl()}/invoice/${inv.number}?k=${encodeURIComponent(b.k || "")}&paid=1`, metadata: { invoice: inv.number } }) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.status) return bad("Could not start the payment. Please try again.", 502);
  await db().collection("invoicePayments").doc(reference).set({ reference, invoiceId: inv.id, orderId: inv.orderId, number: inv.number, amount, status: "pending", createdAt: FieldValue.serverTimestamp() });
  return json({ url: j.data.authorization_url });
}
