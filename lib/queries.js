import "server-only";
import { db, snap } from "./firebase-admin";
import { visibleDivisions } from "./rbac";
import { normalizeStaff, isSystemAccount } from "./core/roles.js";
import { protectedUid } from "./roles-store";

export async function listRequests(staff, limit = 300) {
  const s = await db().collection("requests").orderBy("createdAt", "desc").limit(limit).get();
  const vis = visibleDivisions(staff, "requests:view");
  return s.docs.map(snap).filter((r) => !vis || vis.includes(r.division) || r.division === "group");
}
export async function listOrders(staff, limit = 300) {
  const s = await db().collection("orders").orderBy("createdAt", "desc").limit(limit).get();
  const vis = visibleDivisions(staff, "orders:view");
  return s.docs.map(snap).filter((r) => !vis || vis.includes(r.division));
}
/** Staff accounts. By default only employees: the technical Super Admin is not staff (no directory, payroll, tasks or assignments).
 *  Pass { includeSystem: true } on the account and role screens. */
export async function listStaff({ includeSystem = false } = {}) {
  const s = await db().collection("staff").get(),
    pUid = protectedUid();
  return s.docs
    .map((d) => ({ uid: d.id, ...snap(d) }))
    .filter((u) => includeSystem || !isSystemAccount(normalizeStaff(u.uid, u, pUid)))
    .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
}
