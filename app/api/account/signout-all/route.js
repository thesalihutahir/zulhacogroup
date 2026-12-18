import { cookies } from "next/headers";
import { db, FieldValue } from "@/lib/firebase-admin";
import { COOKIE } from "@/lib/session";
import { customerId } from "@/lib/customers";
import { json, bad, customerEmail, sameOrigin } from "@/lib/api";

// "Sign out on all devices": every customer session issued before now stops working (lib/session.js).
export async function POST() {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  const email = await customerEmail();
  if (!email) return bad("Not signed in", 401);
  // +1 s: session times are whole seconds, so a session issued in this same second is also ended
  await db()
    .collection("customers")
    .doc(customerId(email))
    .set({ sessionsValidFrom: Date.now() + 1000, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  (await cookies()).delete(COOKIE);
  return json({ ok: true });
}
