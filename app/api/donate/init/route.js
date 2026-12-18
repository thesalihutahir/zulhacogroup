import crypto from "crypto";
import { z } from "zod";
import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, limited, sameOrigin } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import { AID_FUNDS } from "@/lib/constants";

const schema = z.object({
  amount: z.number().min(100).max(50_000_000),
  name: z.string().max(120).optional(),
  email: z.string().email(),
  anonymous: z.boolean().optional(),
  fund: z.enum(AID_FUNDS).optional(),
  note: z.string().max(300).optional(),
  monthly: z.boolean().optional(),
});
export async function POST(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  if (await limited(req, "donate", 6, 10 * 60000)) return bad("Too many attempts.", 429);
  const s = await getSettings();
  if (!s.donationsEnabled) return bad("Online donations are not open yet.", 403);
  if (!process.env.PAYSTACK_SECRET_KEY) return bad("Payments are not configured.", 503);
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Enter a valid amount (minimum ₦100) and email.");
  // The donation is recorded as pending; the donor then chooses how to pay on our own page.
  const id = `DON-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`,
    key = crypto.randomBytes(16).toString("hex");
  await db()
    .collection("donations")
    .doc(id)
    .set({
      amount: p.data.amount,
      email: p.data.email.toLowerCase(),
      name: p.data.anonymous ? null : p.data.name || null,
      anonymous: !!p.data.anonymous,
      fund: p.data.fund || "General",
      note: p.data.note || "",
      recurring: p.data.monthly ? "monthly" : null,
      key,
      status: "pending",
      createdAt: FieldValue.serverTimestamp(),
    });
  return json({ url: `/donate/pay?id=${id}&k=${key}` });
}
