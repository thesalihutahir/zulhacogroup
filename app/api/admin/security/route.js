import { cookies } from "next/headers";
import { db, FieldValue } from "@/lib/firebase-admin";
import { COOKIE, SESSION_DAYS, APP_SESSION_DAYS, getSession } from "@/lib/session";
import { signSession } from "@/lib/jwt";
import { json, bad, readJson, staffGuard, limited } from "@/lib/api";
import { getSecurity, startEnroll, confirmEnroll, verifyChallenge, disableMfa, newRecovery } from "@/lib/mfa";
import { getSettings } from "@/lib/settings";
import { otpauthUri } from "@/lib/core/totp.js";
import { requiresMfa } from "@/lib/core/totp.js";
import { audit } from "@/lib/audit";

export async function POST(req) {
  const g = await staffGuard(null, null, { allowEnroll: true });
  if (g.error) return g.error;
  const me = g.staff,
    b = await readJson(req);
  if (await limited(req, "security", 20, 10 * 60000)) return bad("Too many attempts. Wait a few minutes.", 429);

  if (b?.action === "totp.start") {
    const sec = await getSecurity(me.uid);
    if (sec?.enabled) return bad("Two-factor sign-in is already on.");
    const secret = await startEnroll(me.uid);
    return json({ secret, uri: otpauthUri("Zulhaco Group", me.email || me.name || "staff", secret) });
  }
  if (b?.action === "totp.confirm") {
    try {
      const codes = await confirmEnroll(me.uid, b.code);
      const app = (await getSession())?.app === true; // enrolling from the admin app: hand it the upgraded token too
      const maxAge = (app ? APP_SESSION_DAYS : SESSION_DAYS) * 86400,
        cookie = await signSession(
          { uid: me.uid, email: me.email || null, staff: true, mfa: "ok", ...(app ? { app: true } : {}) },
          maxAge
        );
      (await cookies()).set(COOKIE, cookie, {
        maxAge,
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
      });
      await audit(me, "mfa.enabled", { id: me.uid });
      return json({ ok: true, recoveryCodes: codes, ...(app ? { token: cookie, expiresIn: maxAge } : {}) });
    } catch (e) {
      return bad(e.message);
    }
  }
  if (b?.action === "totp.disable") {
    const settings = await getSettings();
    if (requiresMfa(settings.require2fa, me))
      return bad("Your organisation requires two-factor sign-in for your role, so it cannot be turned off.", 403);
    const r = await verifyChallenge(me.uid, { code: b.code });
    if (!r.ok)
      return r.locked
        ? bad("Too many wrong codes. Try again in 10 minutes.", 429)
        : bad("That code is not right.", 401);
    await disableMfa(me.uid);
    await audit(me, "mfa.disabled", { id: me.uid });
    return json({ ok: true });
  }
  if (b?.action === "recovery.regenerate") {
    const r = await verifyChallenge(me.uid, { code: b.code });
    if (!r.ok)
      return r.locked
        ? bad("Too many wrong codes. Try again in 10 minutes.", 429)
        : bad("That code is not right.", 401);
    const codes = await newRecovery(me.uid);
    await audit(me, "mfa.recovery_regenerated", { id: me.uid });
    return json({ ok: true, recoveryCodes: codes });
  }
  if (b?.action === "sessions.revoke") {
    await db()
      .collection("staff")
      .doc(me.uid)
      .set({ sessionsValidFrom: Date.now(), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    (await cookies()).delete(COOKIE);
    await audit(me, "session.revoke_all", { id: me.uid });
    return json({ ok: true });
  }
  return bad("Unknown action");
}
