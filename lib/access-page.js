import "server-only";
import { listStaff } from "@/lib/queries";
import { divisions } from "@/lib/content";
import { can, visibleDivisions, hasRole, isSuper } from "@/lib/rbac";
import {
  SWITCHES,
  canAssignRole,
  canManageUser,
  canSwitch,
  normalizeStaff,
  roleLabel,
  switchOn,
} from "@/lib/core/roles.js";
import { protectedUid } from "@/lib/roles-store";
import { getSettings } from "@/lib/settings";
import { forget } from "@/lib/memo";
import { ownedBy } from "@/lib/mail";

const divisionList = () => divisions.map((d) => ({ slug: d.slug, name: d.name }));

/** Staff accounts the person may see, with the positions they may give and the "Can do" switches (Settings > Staff and
 *  positions, website and app). Returns { denied } without users:view. */
export async function loadUsers(me) {
  if (!can(me, "users:view")) return { denied: true };
  const map = me.map,
    vis = visibleDivisions(me, "users:view");
  const all = (await listStaff({ includeSystem: true })).map((d) => normalizeStaff(d.uid, d, protectedUid()));
  const staff = all
    // The technical account is not staff: only its owner sees it here.
    .filter((u) => !u.protected || me.protected)
    .filter(
      (u) =>
        !vis ||
        (u.protected === false &&
          (u.assignments || []).some((a) => (a.divisions || []).some((d) => vis.includes(d) || d === "*")))
    )
    .map((u) => ({
      uid: u.uid,
      name: u.name || "",
      email: u.email || "",
      title: u.title || "",
      photo: u.photo || u.googlePhoto || null,
      active: u.active,
      director: u.director === true,
      mailName: u.mailName || "",
      // An address they have already, which is not changed here (the directors').
      mailFixed: ownedBy(u.email) || "",
      protected: !!u.protected,
      // The technical account is not one of the company's positions.
      positions: u.protected
        ? "Technical owner"
        : [...new Set((u.assignments || []).map((a) => roleLabel(a.roleId, map)))].join(", ") || "No position",
      assignments: (u.assignments || []).map((a) => ({ roleId: a.roleId, divisions: a.divisions || [] })),
      on: SWITCHES.filter((x) => switchOn({ ...u, active: true }, x, map)).map((x) => x.id),
      canEdit: canManageUser(me, u, map).ok,
    }));
  const ceoExists = all.some((u) => u.active && (u.assignments || []).some((a) => a.roleId === "ceo"));
  const opts = { ceoExists };
  const roles = Object.values(map).map((r) => ({
    id: r.id,
    name: r.name,
    scope: r.scope,
    description: r.description || "",
    // The switches this position turns on.
    on: SWITCHES.filter((x) =>
      switchOn({ active: true, assignments: [{ roleId: r.id, divisions: ["*"] }] }, x, map)
    ).map((x) => x.id),
  }));
  const divs = vis || ["*"];
  return {
    staff,
    roles,
    assignable: roles
      .filter((r) => r.id !== "super_admin" && canAssignRole(me, r.id, divs, null, map, opts).ok)
      .map((r) => r.id),
    switches: SWITCHES.map((x) => ({
      id: x.id,
      label: x.label,
      mayOn: canSwitch(me, x.id, true, [], map, opts).ok,
      mayOff: canSwitch(me, x.id, false, [], map, opts).ok,
    })),
    divisions: divisionList(),
    // So that the form does not suggest an address someone has.
    mailTaken: all.map((u) => u.mailName).filter(Boolean),
    canManage: isSuper(me) || hasRole(me, "ceo") || can(me, "users:manage_staff"),
    canSetDirector: !!me.protected || me.director === true,
  };
}

/** One person's page: { person } (null for a new one) with the positions and switches. null when they cannot be seen. */
export async function loadPerson(me, uid) {
  const v = await loadUsers(me);
  if (v.denied) return null;
  const person = uid === "new" ? null : v.staff.find((u) => u.uid === uid);
  if (person === undefined || (uid === "new" && !v.canManage)) return null;
  return { ...v, staff: undefined, person };
}

/** Settings and which parts the person may change. Returns { denied } without either settings permission. */
export async function loadSettings(me) {
  const allow = { tech: can(me, "settings:edit"), biz: can(me, "settings:business") };
  if (!allow.tech && !allow.biz) return { denied: true };
  forget("settings"); // what was just saved, also when another server took the save
  return { allow, settings: await getSettings(), divisions: divisionList() };
}
