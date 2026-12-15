import crypto from "crypto";
import { z } from "zod";
import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, limited, siteUrl, sameOrigin } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import { AID_FUNDS } from "@/lib/constants";

const schema = z.object({ amount: z.number().min(100).max(50_000_000), name: z.string().max(120).optional(), email: z.string().email(), anonymous: z.boolean().optional(), fund: z.enum(AID_FUNDS).optional(), note: z.string().max(300).optional() });
export async function POST(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  if (limited(req, "donate", 6, 10 * 60000)) return bad("Too many attempts.", 429);
  const s = await getSettings();
  if (!s.donationsEnabled) return bad("Online donations are not open yet.", 403);
  if (!process.env.PAYSTACK_SECRET_KEY) return bad("Payments are not configured.", 503);
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Enter a valid amount (minimum ₦100) and email.");
  const reference = `ZGD-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const r = await fetch("https://api.paystack.co/transaction/initialize", {
    method: "POST", headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ email: p.data.email, amount: Math.round(p.data.amount * 100), reference, currency: "NGN", callback_url: `${siteUrl()}/donate/thanks`, metadata: { purpose: "Zulhaco Aid donation" } }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.status) return bad("Could not start the payment. Please try again.", 502);
  await db().collection("donations").doc(reference).set({ reference, amount: p.data.amount, email: p.data.email.toLowerCase(), name: p.data.anonymous ? null : p.data.name || null, anonymous: !!p.data.anonymous, fund: p.data.fund || "General", note: p.data.note || "", status: "pending", createdAt: FieldValue.serverTimestamp() });
  return json({ url: j.data.authorization_url });
}
