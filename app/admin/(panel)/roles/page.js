import { requireStaff } from "@/lib/session";
import { loadRoles } from "@/lib/access-page";
import RoleBuilder from "@/components/admin/RoleBuilder";

export const metadata = { title: "Roles" };
export default async function Roles() {
  const me = await requireStaff("roles:manage");
  const v = await loadRoles(me);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">
          Roles and permissions
        </h1>
        <p className="text-muted">
          Built-in roles are locked. Create custom roles for anything else. You can only grant permissions you hold
          yourself.
        </p>
      </div>
      <RoleBuilder
        roles={v.roles}
        modules={v.modules}
        myCaps={v.myCaps}
        isSuper={v.isSuper}
        canManage={v.canManage}
        inUse={v.inUse}
      />
    </div>
  );
}
