import { z } from "zod";
import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { getCustomer } from "@/lib/session";
import { customerId } from "@/lib/customers";
import { json, bad, readJson, sameOrigin } from "@/lib/api";

const schema = z.object({
  name: z.string().max(120).default(""),
  phone: z.string().max(30).default(""),
  organisation: z.string().max(160).default(""),
  city: z.string().max(100).default(""),
  addresses: z
    .array(z.object({ label: z.string().max(40), address: z.string().max(300) }))
    .max(5)
    .default([]),
  prefs: z.object({ emailUpdates: z.boolean(), marketing: z.boolean() }),
});
async function me() {
  const s = await getCustomer();
  return s && s.staff !== true && s.email ? s.email.toLowerCase() : null;
}

export async function GET() {
  const email = await me();
  if (!email) return bad("Not signed in", 401);
  const d = await db().collection("customers").doc(customerId(email)).get();
  return json({ profile: d.exists ? snap(d) : { email } });
}
export async function POST(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  const email = await me();
  if (!email) return bad("Not signed in", 401);
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Please check your details.");
  const x = p.data;
  await db()
    .collection("customers")
    .doc(customerId(email))
    .set(
      {
        email,
        name: x.name,
        phone: x.phone,
        organisation: x.organisation,
        city: x.city,
        addresses: x.addresses,
        prefs: { ...x.prefs, updatedAt: Date.now() },
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  return json({ ok: true });
}
