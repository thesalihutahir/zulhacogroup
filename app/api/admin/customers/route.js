import { z } from "zod";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { db, snap, FieldValue } from "@/lib/firebase-admin";
import { audit } from "@/lib/audit";
import { idempotent } from "@/lib/idempotency";
import { customerDocId, phoneKey } from "@/lib/core/customers.js";

const schema = z.object({
  name: z.string().trim().min(2, "Enter their name.").max(120),
  phone: z
    .string()
    .trim()
    .max(30)
    .refine((v) => phoneKey(v), "Enter their phone number."),
  email: z.string().trim().email("That email address does not look right.").max(160).optional().or(z.literal("")),
  organisation: z.string().trim().max(160).optional(),
});

/** A new customer without a job yet. A number or email we already have is not added a second time. */
async function handlePOST(req) {
  const g = await staffGuard("requests:create");
  if (g.error) return g.error;
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad(p.error.issues[0].message);
  const b = p.data,
    email = b.email ? b.email.toLowerCase() : null;
  const all = (await db().collection("customers").limit(1000).get()).docs.map(snap);
  const twin = all.find((c) => (email && c.email === email) || phoneKey(c.phone) === phoneKey(b.phone));
  if (twin) return json({ error: `${twin.name || "A customer"} already has this number or email.`, id: twin.id }, 409);
  const id = customerDocId(b);
  await db()
    .collection("customers")
    .doc(id)
    .set(
      {
        email,
        name: b.name,
        phone: b.phone,
        organisation: b.organisation || null,
        createdByStaff: g.staff.uid,
        createdAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  await audit(g.staff, "customer.create", { id, label: b.name });
  return json({ ok: true, id });
}
export const POST = idempotent(handlePOST, "customers.new");
