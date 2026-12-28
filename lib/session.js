import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { bearerToken } from "./core/bearer.js";
import { redirect } from "next/navigation";
import { db } from "./firebase-admin";
import { signSession, verifySession } from "./jwt";
import { normalizeStaff } from "./core/roles.js";
import { getRolesMap, protectedUid } from "./roles-store";
import { isOurHost } from "./core/division-address.js";

/** Customers and staff have a cookie each, so one browser can be signed in to both sides and signing in to one
 *  never ends the other. LEGACY is the single cookie used before 28 December 2026; it is still accepted until it expires. */
export const CUSTOMER_COOKIE = "zg_customer";
export const STAFF_COOKIE = "zg_admin";
export const LEGACY_COOKIE = "zg_session";
export const STAFF_DAYS = 5;
export const CUSTOMER_DAYS = 30;
/** Staff signed in on the Android admin app stay signed in longer; "sign out everywhere" still ends it at once. */
export const APP_SESSION_DAYS = 14;
const DAY = 86400;
export const sessionSeconds = ({ staff, app }) => (app ? APP_SESSION_DAYS : staff ? STAFF_DAYS : CUSTOMER_DAYS) * DAY;
/** However often it is used, a session ends this many days after the person last signed in with their password. */
const LONGEST_DAYS = { staff: 30, customer: 180 };

async function readCookie(name) {
  const jar = await cookies();
  for (const n of [name, LEGACY_COOKIE]) {
    const v = jar.get(n)?.value;
    const s = v ? await verifySession(v).catch(() => null) : null;
    if (s && (s.staff === true) === (name === STAFF_COOKIE)) return s;
  }
  return null;
}
/** Staff sign in on admin.zulhacogroup.com, and codes printed on papers open on the main address, where "Hand over"
 *  must still know them. So the staff cookie covers our addresses; the customer's stays on the main one. */
async function staffDomain() {
  const base = new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").hostname;
  const h = await headers().catch(() => null),
    host = h?.get("x-forwarded-host") || h?.get("host") || "";
  return base.includes(".") && isOurHost(host) ? { domain: base } : {};
}
/** Writes a signed session to its own cookie (route handlers only). */
export async function setSessionCookie(payload) {
  const maxAge = sessionSeconds(payload),
    value = await signSession({ auth: Math.floor(Date.now() / 1000), ...payload }, maxAge),
    jar = await cookies();
  jar.set(payload.staff === true ? STAFF_COOKIE : CUSTOMER_COOKIE, value, {
    maxAge,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    ...(payload.staff === true ? await staffDomain() : {}),
  });
}
/** Signs one side out. The old shared cookie goes too when it belongs to that side. */
export async function clearSessionCookie(side) {
  const jar = await cookies(),
    old = await verifySession(jar.get(LEGACY_COOKIE)?.value).catch(() => null);
  if (side === "staff") jar.delete({ name: STAFF_COOKIE, path: "/", ...(await staffDomain()) });
  else jar.delete(CUSTOMER_COOKIE);
  if (!old || (old.staff === true) === (side === "staff")) jar.delete(LEGACY_COOKIE);
}
/** Keeps people who are using the site signed in: a session older than half a day is replaced by a fresh one
 *  (route handlers only; the live connection calls it). Half-finished staff sign-ins are left alone. */
export async function renewSession(s) {
  if (!s || s.app || s.mfa === "pending" || s.mfa === "enroll") return false;
  const now = Date.now() / 1000,
    auth = s.auth || s.iat || 0;
  if (now - (s.iat || 0) < DAY / 2) return false;
  if (now - auth > LONGEST_DAYS[s.staff === true ? "staff" : "customer"] * DAY) return false;
  const { iat: _iat, exp: _exp, ...rest } = s;
  await setSessionCookie({ ...rest, auth });
  return true;
}

/** The signed-in customer, or null. */
export const getCustomer = cache(async () => {
  const s = await readCookie(CUSTOMER_COOKIE).catch(() => null);
  if (!s?.email) return null;
  return (await customerSessionValid(s)) ? s : null;
});
/** The staff session as signed (it may be half finished: see getStaff), or null. The admin app sends the same signed
 *  session as "Authorization: Bearer …"; browsers never add that header, so it can't be used for cross-site requests. */
export const getStaffSession = cache(async () => {
  try {
    const s = await readCookie(STAFF_COOKIE);
    if (s) return s;
    const b = bearerToken((await headers()).get("authorization")),
      v = b ? await verifySession(b) : null;
    return v?.staff === true ? v : null;
  } catch {
    return null;
  }
});
/** For routes both sides use (profile picture, notifications, live updates): the side whose page is asking,
 *  or the only side that is signed in. Pages should use getCustomer or getStaff. */
export const getSession = cache(async () => {
  let admin = false;
  try {
    const h = await headers();
    admin = !!h.get("authorization") || new URL(h.get("referer") || "").pathname.startsWith("/admin");
  } catch {}
  return admin
    ? (await getStaffSession()) || (await getCustomer())
    : (await getCustomer()) || (await getStaffSession());
});

/** A customer session ends when the customer record is gone (erased at their request) or when they chose
 *  "sign out on all devices" after it was issued. Staff sessions are checked in getStaff. */
async function customerSessionValid(s) {
  const read = () => db().collection("customers").doc(String(s.email).toLowerCase().replace(/\//g, "_")).get();
  let d;
  try {
    d = await read().catch(read);
  } catch (e) {
    // The database did not answer. That is not a sign-out: the signed cookie still says who this is.
    console.error("customer session check", e.message);
    return true;
  }
  if (!d.exists) return false;
  return (s.iat || 0) * 1000 >= (d.data().sessionsValidFrom || 0);
}

/** The signed-in staff member, or null. Throws when the database does not answer, so a hiccup shows
 *  "try again" and never looks like being signed out. */
export const getStaff = cache(async () => {
  const s = await getStaffSession();
  if (!s || s.staff !== true || s.mfa === "pending") return null; // a half-finished sign-in (password done, code not yet) is not a session
  const pUid = protectedUid();
  try {
    const read = () => db().collection("staff").doc(s.uid).get();
    const d = await read().catch(read);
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
  } catch (e) {
    if (s.uid === pUid) {
      const st = normalizeStaff(s.uid, { email: s.email }, pUid);
      st.map = (await getRolesMap().catch(() => null)) || undefined;
      return st;
    }
    console.error("staff session check", e.message);
    throw new Error("We could not check your sign-in just now. Please try again.");
  }
});

export async function requireStaff(perm) {
  const staff = await getStaff();
  if (!staff) {
    const s = await getStaffSession();
    redirect(s?.staff === true && s.mfa === "pending" ? "/admin/2fa" : "/admin/login");
  }
  if (perm) {
    const { can } = await import("./rbac");
    if (!can(staff, perm)) redirect("/admin?denied=1");
  }
  return staff;
}
export async function requireCustomer() {
  const s = await getCustomer();
  if (!s) redirect("/account/login");
  return { uid: s.uid, email: s.email.toLowerCase() };
}
