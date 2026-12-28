import { adminAuth, db, FieldValue } from "@/lib/firebase-admin";
import { sessionSeconds, setSessionCookie, clearSessionCookie } from "@/lib/session";
import { signSession } from "@/lib/jwt";
import { json, bad, readJson, limited, sameOrigin } from "@/lib/api";
import { protectedUid } from "@/lib/roles-store";
import { getSecurity } from "@/lib/mfa";
import { getSettings } from "@/lib/settings";
import { normalizeStaff } from "@/lib/core/roles.js";
import { requiresMfa } from "@/lib/core/totp.js";

export async function POST(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  if (await limited(req, "session", 20)) return bad("Too many attempts. Try again shortly.", 429);
  const body = await readJson(req);
  if (!body?.idToken) return bad("Missing token");
  let mfa = "ok";
  try {
    const decoded = await adminAuth().verifyIdToken(body.idToken);
    if (Date.now() / 1000 - decoded.auth_time > 300) return bad("Please sign in again", 401);
    if (body.kind === "staff") {
      if (decoded.staff !== true) return bad("This account is not a staff account", 403);
      let sdoc = null;
      if (decoded.uid !== protectedUid()) {
        const s = await db().collection("staff").doc(decoded.uid).get();
        if (!s.exists || s.data().active === false) return bad("This staff account is disabled", 403);
        sdoc = s.data();
      }
      const [sec, settings] = await Promise.all([getSecurity(decoded.uid, { strict: true }), getSettings()]);
      const me = normalizeStaff(decoded.uid, { email: decoded.email, ...(sdoc || {}) }, protectedUid());
      mfa = sec?.enabled ? "pending" : requiresMfa(settings.require2fa, me) ? "enroll" : "ok";
      if (decoded.picture && sdoc)
        await db()
          .collection("staff")
          .doc(decoded.uid)
          .set({ googlePhoto: String(decoded.picture).slice(0, 500) }, { merge: true })
          .catch(() => {});
    } else {
      if (decoded.firebase?.sign_in_provider === "anonymous" || !decoded.email || !decoded.email_verified)
        return bad("Verified email required", 403);
      if (decoded.staff === true) return bad("Use the staff sign-in", 403);
      const id = decoded.email.toLowerCase().replace(/\//g, "_"),
        ref = db().collection("customers").doc(id),
        cur = await ref.get();
      // Details given at sign-up (or the name Google provides) fill an empty profile; they never overwrite saved details.
      const pf = body.profile && typeof body.profile === "object" ? body.profile : {},
        have = cur.exists ? cur.data() : {};
      const name = String(pf.name || decoded.name || "")
          .trim()
          .slice(0, 120),
        phone = String(pf.phone || "")
          .replace(/[^\d+ ]/g, "")
          .slice(0, 30);
      await ref.set(
        {
          email: decoded.email.toLowerCase(),
          uid: decoded.uid,
          provider: decoded.firebase?.sign_in_provider || null,
          lastLoginAt: FieldValue.serverTimestamp(),
          // The Google account's photo is shown until the customer uploads their own (lib/core/avatar.js).
          ...(decoded.picture ? { googlePhoto: String(decoded.picture).slice(0, 500) } : {}),
          ...(!have.name && name.length >= 2 ? { name } : {}),
          ...(!have.phone && phone.length >= 7 ? { phone } : {}),
          ...(!cur.exists ? { createdAt: FieldValue.serverTimestamp() } : {}),
        },
        { merge: true }
      );
    }
    // The admin app (staff only) gets the signed session back as a token instead of relying on a cookie.
    const app = body.client === "app" && decoded.staff === true;
    const payload = {
      uid: decoded.uid,
      email: decoded.email || null,
      staff: decoded.staff === true,
      ...(decoded.staff === true ? { mfa } : {}),
      ...(app ? { app: true } : {}),
    };
    if (app)
      return json({
        ok: true,
        mfa,
        token: await signSession(payload, sessionSeconds(payload)),
        expiresIn: sessionSeconds(payload),
      });
    await setSessionCookie(payload);
    return json({ ok: true, mfa });
  } catch (e) {
    console.error("session sign-in", e.message);
    return bad("Sign-in failed", 401);
  }
}
/** Signs out of one side: the admin (?side=staff) or the customer account. The other side stays signed in. */
export async function DELETE(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  await clearSessionCookie(new URL(req.url).searchParams.get("side") === "staff" ? "staff" : "customer");
  return json({ ok: true });
}
