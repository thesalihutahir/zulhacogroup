import { requireStaff } from "@/lib/session";
import { loadUsers } from "@/lib/access-page";
import PageHead from "@/components/shell/PageHead";
import { Button } from "@/components/ui/core";
import { Item, Items } from "@/components/ui/rows";

export const metadata = { title: "Staff and positions" };

/** Everyone who can sign in, with their position (approved 27 Dec 2026). */
export default async function Staff() {
  const me = await requireStaff("users:view");
  const v = await loadUsers(me);
  return (
    <div>
      <PageHead
        title="Staff and positions"
        action={
          v.canManage ? (
            <Button href="/admin/users/new" icon="plus" size="sm">
              Add a person
            </Button>
          ) : null
        }
      />
      <Items label="Staff" className="max-w-3xl">
        {v.staff.map((u) => (
          <Item
            key={u.uid}
            href={`/admin/users/${u.uid}`}
            icon="user"
            title={u.name || u.email}
            sub={u.active ? u.positions : `${u.positions}, cannot sign in`}
          />
        ))}
        {!v.staff.length && <Item icon="users" title="Nobody yet" sub="Add the first person" />}
      </Items>
    </div>
  );
}
