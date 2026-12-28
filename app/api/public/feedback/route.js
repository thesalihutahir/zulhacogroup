import { z } from "zod";
import { db, FieldValue } from "@/lib/firebase-admin";
import { notifyCapability } from "@/lib/notify";
import { json, bad, readJson, limited, customerAuth, loadRequestByRef, sameOrigin } from "@/lib/api";

const schema = z.object({ ref: z.string().max(40), k: z.string().max(80).optional(), rating: z.number().int().min(1).max(5), text: z.string().min(10).max(1000), showName: z.boolean().default(false) });
export async function POST(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  if (await limited(req, "feedback", 5, 10 * 60000)) return bad("Too many attempts.", 429);
  const p = schema.safeParse(await readJson(req));
  if (!p.success) return bad("Please give a rating and a few words (at least 10 characters).");
  const r = await loadRequestByRef(p.data.ref.toUpperCase());
  if (!r || !(await customerAuth(req, r, p.data.k))) return bad("Not authorised", 403);
  const os = await db().collection("orders").where("requestId", "==", r.id).limit(1).get();
  if (os.empty || os.docs[0].data().status !== "completed") return bad("You can leave feedback once your order is complete.");
  const ref = db().collection("testimonials").doc(r.id);
  if ((await ref.get()).exists) return bad("Thank you, we already have your feedback.");
  await ref.set({ requestId: r.id, ref: r.ref, division: r.division, rating: p.data.rating, text: p.data.text.trim(), name: p.data.showName ? String(r.contact?.name || "").split(" ")[0] : "", status: "pending", createdAt: FieldValue.serverTimestamp() });
  await notifyCapability("customers:view", r.division, {
    title: `New feedback: ${p.data.rating} out of 5`,
    body: `${r.ref}: ${p.data.text.trim()}`,
    href: "/admin/customers/feedback",
  });
  return json({ ok: true });
}
