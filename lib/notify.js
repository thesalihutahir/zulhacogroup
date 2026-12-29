import "server-only";
import { db, FieldValue } from "./firebase-admin";
import { can, hasRole, normalizeStaff } from "./core/roles.js";
import { protectedUid, getRolesMap } from "./roles-store";
import { pushToStaff } from "./push";

/** In-app notification for one staff member. An email that came in (type "email") goes to their phone or computer but
 *  not on the bell: the Email page already counts it, and it would bury jobs and payments. Never throws: a failed notification must not break the action. */
export async function notifyUser(uid, { title, body = "", href = "/admin", type = "info" }) {
  if (!uid) return;
  try {
    if (type !== "email")
      await db()
        .collection("inbox")
        .add({
          uid,
          title: String(title).slice(0, 140),
          body: String(body).slice(0, 300),
          href,
          type,
          read: false,
          createdAt: FieldValue.serverTimestamp(),
          createdMs: Date.now(),
        });
    await pushToStaff(uid, { title, body, href, sound: type === "money" ? "payment" : "notify" });
  } catch (e) {
    console.error("notify failed", e.message);
  }
}
/** The active staff who hold a capability (for a division). The Super Admin is included only for what its technical role covers. */
export async function staffWith(cap, division = null) {
  const [snap, map] = await Promise.all([db().collection("staff").limit(300).get(), getRolesMap()]),
    pUid = protectedUid();
  const people = snap.docs
    .filter((d) => d.data().active !== false && d.id !== pUid)
    .map((d) => normalizeStaff(d.id, d.data(), pUid));
  if (pUid) people.push(normalizeStaff(pUid, {}, pUid));
  return people.filter((s) => can(s, cap, division, map));
}
/** Notify everyone who holds a capability (for a division). */
export async function notifyCapability(cap, division, payload, { excludeUid } = {}) {
  try {
    const targets = (await staffWith(cap, division)).filter((s) => s.uid !== excludeUid);
    await Promise.all(targets.slice(0, 60).map((s) => notifyUser(s.uid, payload)));
  } catch (e) {
    console.error("notifyCapability failed", e.message);
  }
}
/** Notify the directors (people marked as directors, the CEO and the CFO). */
export async function notifyDirectors(payload, { excludeUid } = {}) {
  try {
    const s = await db().collection("staff").limit(300).get(),
      pUid = protectedUid();
    const people = s.docs
      .filter((d) => d.data().active !== false && d.id !== pUid)
      .map((d) => normalizeStaff(d.id, d.data(), pUid))
      .filter((p) => p.uid !== excludeUid && (p.director === true || hasRole(p, "ceo") || hasRole(p, "cfo")));
    await Promise.all(people.map((p) => notifyUser(p.uid, payload)));
  } catch (e) {
    console.error("notifyDirectors failed", e.message);
  }
}
