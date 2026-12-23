import { requireStaff } from "@/lib/session";
import { loadUsers } from "@/lib/access-page";
import UserManager from "@/components/admin/UserManager";

export const metadata = { title: "Staff" };
export default async function Users() {
  const me = await requireStaff("users:view");
  const v = await loadUsers(me);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">Accounts</h1>
        <p className="text-muted">
          Sign-in accounts and their roles. One person can hold several roles; job titles are just labels. Roles that
          handle money or approvals are given by the CEO.
        </p>
      </div>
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
