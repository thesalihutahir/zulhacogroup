import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./firebase-admin";
import { verifySession } from "./jwt";

export const COOKIE = "zg_session";
export const SESSION_DAYS = 5;

export const getSession = cache(async () => {
  try {
    const c = (await cookies()).get(COOKIE)?.value;
    if (!c) return null;
    return await verifySession(c);
  } catch { return null; }
});

export const getStaff = cache(async () => {
  const s = await getSession();
  if (!s || s.staff !== true) return null;
  try {
    const d = await db().collection("staff").doc(s.uid).get();
    if (!d.exists || d.data().active === false) return null;
    return { uid: s.uid, email: s.email, ...d.data() };
  } catch { return null; }
});

export async function requireStaff(perm) {
  const staff = await getStaff();
  if (!staff) redirect("/admin/login");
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
