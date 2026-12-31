import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { bearerToken } from "./core/bearer.js";
import { redirect } from "next/navigation";
import { db } from "./firebase-admin";
import { signSession, verifySession } from "./jwt";
import { normalizeStaff } from "./core/roles.js";
import { getRolesMap, protectedUid } from "./roles-store";
import { isAdminPage, isOurHost, isPublicHost } from "./core/division-address.js";

/** Customers and staff have a cookie each, so one browser can be signed in to both sides and signing in to one never
 *  ends the other. Both cover all our addresses: customers ask for a quote on a division's address and follow it on
 *  the main one. The staff cookie counts on admin.zulhacogroup.com only: on the public pages nobody is staff, whoever
 *  is signed in to the admin in the same browser (founders, 31 Dec 2026).
 *  The names changed on 28 December 2026: the older cookies belong to one address, where signing out on another could
 *  not remove them, so they are no longer accepted. */
export const CUSTOMER_COOKIE = "zg_client";
export const STAFF_COOKIE = "zg_admin";
export const STAFF_DAYS = 5;
export const CUSTOMER_DAYS = 30;
/** Staff signed in on the Android admin app stay signed in longer; "sign out everywhere" still ends it at once. */
export const APP_SESSION_DAYS = 14;
const DAY = 86400;
export const sessionSeconds = ({ staff, app }) => (app ? APP_SESSION_DAYS : staff ? STAFF_DAYS : CUSTOMER_DAYS) * DAY;
/** However often it is used, a session ends this many days after the person last signed in with their password. */
const LONGEST_DAYS = { staff: 30, customer: 180 };

async function readCookie(name) {
  const v = (await cookies()).get(name)?.value;
  const s = v ? await verifySession(v).catch(() => null) : null;
  return s && (s.staff === true) === (name === STAFF_COOKIE) ? s : null;
}
/** The address this request was made to. */
async function askedHost() {
  const h = await headers().catch(() => null);
  return h?.get("x-forwarded-host") || h?.get("host") || "";
}
/** The part of a cookie that shares it between our addresses. */
async function cookieDomain() {
  const base = new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").hostname;
  return base.includes(".") && isOurHost(await askedHost()) ? { domain: base } : {};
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
    ...(await cookieDomain()),
  });
}
/** Signs one side out, on all our addresses. */
export async function clearSessionCookie(side) {
  const name = side === "staff" ? STAFF_COOKIE : CUSTOMER_COOKIE;
  (await cookies()).delete({ name, path: "/", ...(await cookieDomain()) });
}
/** Keeps people who are using the site signed in: a session older than half a day is replaced by a fresh one
 *  (route handlers only; the live connection calls it). Half-finished staff sign-ins are left alone. */
export async function renewSession(s) {
  if (!s || s.app || s.mfa === "pending" || s.mfa === "enroll") return false;
  const now = Date.now() / 1000,
    auth = s.auth || s.iat || 0;
  if (now - auth > LONGEST_DAYS[s.staff === true ? "staff" : "customer"] * DAY) return false;
  if (now - (s.iat || 0) < DAY / 2) return false;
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
/** The staff session as signed (it may be half finished: see getStaff), or null. The cookie is not read on the public
 *  website's addresses. The admin app, which calls the main one, sends the same signed session as "Authorization:
 *  Bearer …"; browsers never add that header, so it can't be used for cross-site requests. */
export const getStaffSession = cache(async () => {
  try {
    const s = isPublicHost(await askedHost()) ? null : await readCookie(STAFF_COOKIE);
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
    admin = !!h.get("authorization") || isAdminPage(h.get("referer") || "");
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
