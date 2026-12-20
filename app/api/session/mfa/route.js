import { cookies } from "next/headers";
import { COOKIE, SESSION_DAYS, APP_SESSION_DAYS, getSession } from "@/lib/session";
import { signSession } from "@/lib/jwt";
import { verifyChallenge } from "@/lib/mfa";
import { json, bad, readJson, limited, sameOrigin } from "@/lib/api";
import { audit } from "@/lib/audit";

// Second step of staff sign-in: prove possession of the authenticator (or a recovery code).
export async function POST(req) {
  if (!(await sameOrigin())) return bad("Request blocked: it did not come from this site.", 403);
  if (await limited(req, "mfa", 8, 10 * 60000)) return bad("Too many attempts. Wait a few minutes and try again.", 429);
  const s = await getSession();
  if (!s || s.staff !== true || s.mfa !== "pending") return bad("Sign in with your password first.", 401);
  if (await limited({ headers: new Headers({ "x-forwarded-for": `uid-${s.uid}` }) }, "mfa-uid", 8, 10 * 60000))
    return bad("Too many attempts. Wait a few minutes and try again.", 429);
  const b = await readJson(req),
    who = { uid: s.uid, email: s.email, name: s.email };
  const r = await verifyChallenge(s.uid, { code: b?.code, recovery: b?.recovery });
  if (!r.ok) {
    await audit(who, r.locked ? "mfa.locked" : "mfa.failed", { id: s.uid });
    return r.locked ? bad("Too many wrong codes. Try again in 10 minutes.", 429) : bad("That code is not right.", 401);
  }
  const app = s.app === true,
    maxAge = (app ? APP_SESSION_DAYS : SESSION_DAYS) * 86400,
    cookie = await signSession(
      { uid: s.uid, email: s.email, staff: true, mfa: "ok", ...(app ? { app: true } : {}) },
      maxAge
    );
  if (app) {
    await audit(who, r.usedRecovery ? "mfa.recovery_used" : "mfa.passed", { id: s.uid });
    return json({ ok: true, usedRecovery: !!r.usedRecovery, left: r.left ?? null, token: cookie, expiresIn: maxAge });
  }
  (await cookies()).set(COOKIE, cookie, {
    maxAge,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
  await audit(who, r.usedRecovery ? "mfa.recovery_used" : "mfa.passed", { id: s.uid });
  return json({ ok: true, usedRecovery: !!r.usedRecovery, left: r.left ?? null });
}
