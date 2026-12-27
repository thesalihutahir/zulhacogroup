import { requireStaff } from "@/lib/session";
import { loadUsers } from "@/lib/access-page";
import UserManager from "@/components/admin/UserManager";
import PageHead from "@/components/shell/PageHead";

export const metadata = { title: "Staff" };
export default async function Users() {
  const me = await requireStaff("users:view");
  const v = await loadUsers(me);
  return (
    <div className="space-y-5">
      <PageHead title="Staff and positions" sub="Who can sign in and what each person can do." />
      <UserManager
        staff={v.staff}
        roles={v.roles}
        assignable={v.assignable}
        divisions={v.divisions}
        canManage={v.canManage}
        canSetDirector={v.canSetDirector}
      />
    </div>
  );
}
