import { cookies } from "next/headers";
import { adminAuth, db, FieldValue } from "@/lib/firebase-admin";
import { COOKIE, SESSION_DAYS } from "@/lib/session";
import { signSession } from "@/lib/jwt";
import { json, bad, readJson, limited } from "@/lib/api";
import { protectedUid } from "@/lib/roles-store";

export async function POST(req) {
  if (limited(req, "session", 20)) return bad("Too many attempts. Try again shortly.", 429);
  const body = await readJson(req);
  if (!body?.idToken) return bad("Missing token");
  try {
    const decoded = await adminAuth().verifyIdToken(body.idToken);
    if (Date.now() / 1000 - decoded.auth_time > 300) return bad("Please sign in again", 401);
    if (body.kind === "staff") {
      if (decoded.staff !== true) return bad("This account is not a staff account", 403);
      if (decoded.uid !== protectedUid()) {
        const s = await db().collection("staff").doc(decoded.uid).get();
        if (!s.exists || s.data().active === false) return bad("This staff account is disabled", 403);
      }
    } else {
      if (decoded.firebase?.sign_in_provider === "anonymous" || !decoded.email || !decoded.email_verified) return bad("Verified email required", 403);
      if (decoded.staff === true) return bad("Use the staff sign-in", 403);
      const id = decoded.email.toLowerCase().replace(/\//g, "_");
      await db().collection("customers").doc(id).set({ email: decoded.email.toLowerCase(), uid: decoded.uid, lastLoginAt: FieldValue.serverTimestamp() }, { merge: true });
    }
    const maxAge = SESSION_DAYS * 24 * 60 * 60;
    const cookie = await signSession({ uid: decoded.uid, email: decoded.email || null, staff: decoded.staff === true }, maxAge);
    (await cookies()).set(COOKIE, cookie, { maxAge, httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" });
    return json({ ok: true });
  } catch (e) { return bad("Sign-in failed", 401); }
}
export async function DELETE() {
  (await cookies()).delete(COOKIE);
  return json({ ok: true });
}
