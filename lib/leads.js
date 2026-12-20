import "server-only";
import { db, firebaseReady } from "./firebase-admin";
import { can, visibleDivisions } from "./rbac";

/** Website call-back requests this person may turn into requests (newest first). */
export async function loadLeads(staff) {
  if (!firebaseReady() || !can(staff, "requests:create")) return [];
  const vis = visibleDivisions(staff, "requests:create");
  const snap = await db()
    .collection("leads")
    .limit(200)
    .get()
    .catch(() => null);
  return (snap?.docs || [])
    .map((d) => ({ id: d.id, ...d.data(), createdAt: null }))
    .filter((l) => !vis || vis.includes(l.division))
    .sort((a, b) => b.createdMs - a.createdMs);
}
