import { ADMIN_NAV } from "@/lib/nav";
import { can } from "@/lib/rbac";
import { roleLabel } from "@/lib/core/roles.js";
import AdminNav from "./AdminNav";

export default function AdminShell({ staff, modules = {}, children }) {
  const items = ADMIN_NAV.filter((i) => (!i.cap || can(staff, i.cap)) && (!i.module || modules[i.module] !== false)).map(({ href, label, icon, section, phone }) => ({ href, label, icon, section, phone: !!phone }));
  const roles = staff.protected ? "Super Admin (protected)" : [...new Set((staff.assignments || []).map((a) => roleLabel(a.roleId, staff.map)))].join(", ") || "Staff";
  return (
    <div data-world="group">
      <AdminNav items={items} me={{ name: staff.name || staff.email || "Staff", roles, isProtected: !!staff.protected }}>{children}</AdminNav>
    </div>
  );
}
