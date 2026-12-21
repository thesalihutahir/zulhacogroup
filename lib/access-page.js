import "server-only";
import { listStaff } from "@/lib/queries";
import { divisions } from "@/lib/content";
import { can, visibleDivisions, hasRole, isSuper } from "@/lib/rbac";
import { canAssignRole, normalizeStaff, ALL_DIVISIONS } from "@/lib/core/roles.js";
import { protectedUid } from "@/lib/roles-store";
import { MODULES, CAP_KEYS } from "@/lib/core/capabilities.js";
import { getSettings } from "@/lib/settings";

const divisionList = () => divisions.map((d) => ({ slug: d.slug, name: d.name }));

/** Staff accounts the person may see, with the roles they may hand out. Returns { denied } without users:view. */
export async function loadUsers(me) {
  if (!can(me, "users:view")) return { denied: true };
  const map = me.map,
    vis = visibleDivisions(me, "users:view");
  const all = (await listStaff({ includeSystem: true })).map((d) => normalizeStaff(d.uid, d, protectedUid()));
  const staff = all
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
      protected: !!u.protected,
      assignments: (u.assignments || []).map((a) => ({ roleId: a.roleId, divisions: a.divisions || [] })),
    }));
  const roles = Object.values(map).map((r) => ({
    id: r.id,
    name: r.name,
    scope: r.scope,
    description: r.description || "",
  }));
  const divs = vis || ALL_DIVISIONS;
  const ceoExists = all.some((u) => u.active && (u.assignments || []).some((a) => a.roleId === "ceo"));
  const assignable = roles.filter((r) => canAssignRole(me, r.id, divs, null, map, { ceoExists }).ok).map((r) => r.id);
  return {
    staff,
    roles,
    assignable,
    divisions: divisionList(),
    canManage: isSuper(me) || hasRole(me, "ceo") || can(me, "users:manage_staff"),
    canSetDirector: !!me.protected || me.director === true,
  };
}

/** Roles with how many people hold each. Returns { denied } without roles:manage. */
export async function loadRoles(me) {
  if (!can(me, "roles:manage")) return { denied: true };
  const staff = await listStaff({ includeSystem: true });
  const inUse = {};
  staff.forEach((u) =>
    (u.assignments || (u.roles || []).map((r) => ({ roleId: r }))).forEach((a) => {
      inUse[a.roleId] = (inUse[a.roleId] || 0) + 1;
    })
  );
  const roles = Object.values(me.map).map((r) => ({
    id: r.id,
    name: r.name,
    scope: r.scope,
    description: r.description || "",
    capabilities: r.capabilities,
    builtin: !!r.builtin,
  }));
  return {
    roles,
    modules: MODULES,
    myCaps: CAP_KEYS.filter((k) => can(me, k)),
    isSuper: isSuper(me),
    canManage: true,
    inUse,
  };
}

/** Settings and which parts the person may change. Returns { denied } without either settings permission. */
export async function loadSettings(me) {
  const allow = { tech: can(me, "settings:edit"), biz: can(me, "settings:business") };
  if (!allow.tech && !allow.biz) return { denied: true };
  return { allow, settings: await getSettings(), divisions: divisionList() };
}
