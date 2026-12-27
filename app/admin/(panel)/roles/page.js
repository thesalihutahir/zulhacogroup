import { requireStaff } from "@/lib/session";
import { loadRoles } from "@/lib/access-page";
import RoleBuilder from "@/components/admin/RoleBuilder";
import PageHead from "@/components/shell/PageHead";

export const metadata = { title: "Roles" };
export default async function Roles() {
  const me = await requireStaff("roles:manage");
  const v = await loadRoles(me);
  return (
    <div className="space-y-5">
      <PageHead
        title="What each position can do"
        sub="The company positions are fixed. Add your own for anything else."
      />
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
