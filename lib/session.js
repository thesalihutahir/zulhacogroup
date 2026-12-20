import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { bearerToken } from "./core/bearer.js";
import { redirect } from "next/navigation";
import { db } from "./firebase-admin";
import { verifySession } from "./jwt";
import { normalizeStaff } from "./core/roles.js";
import { getRolesMap, protectedUid } from "./roles-store";

export const COOKIE = "zg_session";
export const SESSION_DAYS = 5;
/** Staff signed in on the Android admin app stay signed in longer; "sign out everywhere" still ends it at once. */
export const APP_SESSION_DAYS = 14;

export const getSession = cache(async () => {
  try {
    // The website uses the cookie; the admin app sends the same signed session as "Authorization: Bearer …".
    // Browsers never add that header by themselves, so it can't be used for cross-site requests.
    let c = (await cookies()).get(COOKIE)?.value;
    if (!c) c = bearerToken((await headers()).get("authorization"));
    if (!c) return null;
    const s = await verifySession(c);
    if (s && s.staff !== true && s.email && !(await customerSessionValid(s))) return null;
    return s;
  } catch {
    return null;
  }
});

/** A customer session ends when the customer record is gone (erased at their request) or when they chose
 *  "sign out on all devices" after it was issued. Staff sessions are checked in getStaff. */
async function customerSessionValid(s) {
  const d = await db().collection("customers").doc(String(s.email).toLowerCase().replace(/\//g, "_")).get();
  if (!d.exists) return false;
  return (s.iat || 0) * 1000 >= (d.data().sessionsValidFrom || 0);
}

export const getStaff = cache(async () => {
  const s = await getSession();
  if (!s || s.staff !== true || s.mfa === "pending") return null; // a half-finished sign-in (password done, code not yet) is not a session
  const pUid = protectedUid();
  try {
    const d = await db().collection("staff").doc(s.uid).get();
    if (s.uid !== pUid && (!d.exists || d.data().active === false)) return null;
    if (d.exists && (s.iat || 0) * 1000 < (d.data().sessionsValidFrom || 0)) return null; // "sign out everywhere"
    const staff = normalizeStaff(s.uid, { email: s.email, ...(d.exists ? d.data() : {}) }, pUid);
    staff.mustEnroll = s.mfa === "enroll";
    staff.map = await getRolesMap();
    if (s.uid === pUid && (!d.exists || d.data().active === false || !d.data().protected)) {
      // self-heal: the protected account's record is always restored
      db()
        .collection("staff")
        .doc(s.uid)
        .set(
          {
            email: s.email || null,
            name: staff.name,
            title: "Super Admin",
            protected: true,
            active: true,
            assignments: staff.assignments,
            roles: null,
            divisions: null,
          },
          { merge: true }
        )
        .catch(() => {});
    }
    return staff;
  } catch {
    if (s.uid === pUid) {
      const st = normalizeStaff(s.uid, { email: s.email }, pUid);
      st.map = (await getRolesMap().catch(() => null)) || undefined;
      return st;
    }
    return null;
  }
});

export async function requireStaff(perm) {
  const staff = await getStaff();
  if (!staff) {
    const s = await getSession();
    redirect(s?.staff === true && s.mfa === "pending" ? "/admin/2fa" : "/admin/login");
  }
  if (perm) {
    const { can } = await import("./rbac");
    if (!can(staff, perm)) redirect("/admin?denied=1");
  }
  return staff;
}
export async function requireCustomer() {
  const s = await getSession();
  if (!s || s.staff === true || !s.email) redirect("/account/login");
  return { uid: s.uid, email: s.email.toLowerCase() };
}
// For API routes: returns staff or null (never redirects).
export const apiStaff = getStaff;
export const apiSession = getSession;
