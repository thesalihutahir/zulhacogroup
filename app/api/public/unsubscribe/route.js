import { db, FieldValue } from "@/lib/firebase-admin";
import { json, bad, readJson, validUnsub } from "@/lib/api";
import { customerId } from "@/lib/customers";

export async function POST(req) {
  const b = await readJson(req);
  const email = String(b?.e || "").toLowerCase();
  if (!email || !validUnsub(email, String(b?.t || ""))) return bad("This unsubscribe link is not valid.", 403);
  await db().collection("customers").doc(customerId(email)).set({ "prefs.marketing": false, "prefs.unsubscribedAt": Date.now(), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  return json({ ok: true });
}
