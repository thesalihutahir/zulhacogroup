import "server-only";
import { db, snap } from "./firebase-admin";
import { visibleDivisions } from "./rbac";

export async function listRequests(staff, limit = 300) {
  const s = await db().collection("requests").orderBy("createdAt", "desc").limit(limit).get();
  const vis = visibleDivisions(staff, "requests:read");
  return s.docs.map(snap).filter((r) => !vis || vis.includes(r.division) || r.division === "group");
}
export async function listOrders(staff, limit = 300) {
  const s = await db().collection("orders").orderBy("createdAt", "desc").limit(limit).get();
  const vis = visibleDivisions(staff, "orders:read");
  return s.docs.map(snap).filter((r) => !vis || vis.includes(r.division));
}
export async function listStaff() {
  const s = await db().collection("staff").get();
  return s.docs.map((d) => ({ uid: d.id, ...snap(d) })).sort((a, b) => (a.name || "").localeCompare(b.name || ""));
}
