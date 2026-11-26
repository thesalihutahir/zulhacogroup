import { requireStaff } from "@/lib/session";
import { listStaff } from "@/lib/queries";
import { divisions } from "@/lib/content";
import { ROLES } from "@/lib/constants";
import { UserForm } from "@/components/AdminForms";
import { Badge } from "@/components/ui";

export const metadata = { title: "Users" };
export default async function Users() {
  await requireStaff("users:manage");
  const staff = await listStaff();
  const divs = divisions.map((d) => ({ slug: d.slug, name: d.name }));
  return (
    <div className="space-y-4"><h1 className="!text-3xl">Staff and roles</h1>
      <p className="text-slate">A person can hold several roles until positions are filled. Division Manager and Sales / Support roles apply only to the divisions you tick.</p>
      <div className="space-y-3">{staff.map((u) => (
        <details key={u.uid} className="card"><summary className="cursor-pointer"><strong>{u.name || u.email}</strong> <span className="text-slate">{u.email}</span> {u.active === false && <Badge tone="bad">Inactive</Badge>}<br /><span className="text-sm text-slate">{(u.roles || []).map((r) => ROLES[r]).join(", ")}{u.divisions?.length ? ` · ${u.divisions.join(", ")}` : ""}</span></summary>
          <div className="mt-4"><UserForm divisions={divs} user={{ email: u.email, name: u.name || "", roles: u.roles || [], divisions: u.divisions || [], active: u.active !== false }} /></div></details>))}</div>
      <UserForm divisions={divs} />
    </div>
  );
}
