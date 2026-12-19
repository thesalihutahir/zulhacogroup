import { requireStaff } from "@/lib/session";
import { listStaff } from "@/lib/queries";
import { can, isSuper } from "@/lib/rbac";
import { MODULES, CAP_KEYS } from "@/lib/core/capabilities.js";
import RoleBuilder from "@/components/admin/RoleBuilder";

export const metadata = { title: "Roles" };
export default async function Roles() {
  const me = await requireStaff("roles:manage");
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
  const myCaps = CAP_KEYS.filter((k) => can(me, k));
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Roles and permissions</h1>
        <p className="text-muted">
          Built-in roles are locked. Create custom roles for anything else. You can only grant permissions you hold
          yourself.
        </p>
      </div>
      <RoleBuilder
        roles={roles}
        modules={MODULES}
        myCaps={myCaps}
        isSuper={isSuper(me)}
        canManage={can(me, "roles:manage")}
        inUse={inUse}
      />
    </div>
  );
}
