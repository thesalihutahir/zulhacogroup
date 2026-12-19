import { requireStaff } from "@/lib/session";
import { listStaff } from "@/lib/queries";
import { divisions } from "@/lib/content";
import { can, visibleDivisions, hasRole, isSuper } from "@/lib/rbac";
import { canAssignRole, normalizeStaff, ALL_DIVISIONS } from "@/lib/core/roles.js";
import { protectedUid } from "@/lib/roles-store";
import UserManager from "@/components/admin/UserManager";

export const metadata = { title: "Staff" };
export default async function Users() {
  const me = await requireStaff("users:view");
  const map = me.map,
    vis = visibleDivisions(me, "users:view");
  const all = (await listStaff({ includeSystem: true })).map((d) => normalizeStaff(d.uid, d, protectedUid()));
  const rows = all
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
  const canManage = isSuper(me) || hasRole(me, "ceo") || can(me, "users:manage_staff");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Accounts</h1>
        <p className="text-muted">
          Sign-in accounts and their roles. One person can hold several roles; job titles are just labels. Roles that
          handle money or approvals are given by the CEO.
        </p>
      </div>
      <UserManager
        staff={rows}
        roles={roles}
        assignable={assignable}
        divisions={divisions.map((d) => ({ slug: d.slug, name: d.name }))}
        canManage={canManage}
        canSetDirector={!!me.protected || me.director === true}
      />
    </div>
  );
}
