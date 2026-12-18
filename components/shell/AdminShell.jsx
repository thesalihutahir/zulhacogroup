import { ADMIN_NAV } from "@/lib/nav";
import { can } from "@/lib/rbac";
import { roleLabel, isSystemAccount } from "@/lib/core/roles.js";
import AdminNav from "./AdminNav";

export default function AdminShell({ staff, modules = {}, children }) {
  const system = isSystemAccount(staff);
  const items = ADMIN_NAV.filter(
    (i) =>
      (!i.cap || [].concat(i.cap).some((c) => can(staff, c))) &&
      (!i.module || modules[i.module] !== false) &&
      !(i.employee && system)
  ).map(({ href, label, icon, section, phone, exact }) => ({
    href,
    label,
    icon,
    section,
    phone: !!phone,
    exact: !!exact,
  }));
  const roles = staff.protected
    ? "Super Admin (protected)"
    : [...new Set((staff.assignments || []).map((a) => roleLabel(a.roleId, staff.map)))].join(", ") || "Staff";
  return (
    <div data-world="group">
      <AdminNav
        items={items}
        me={{ name: staff.name || staff.email || "Staff", roles, isProtected: !!staff.protected, employee: !system }}
      >
        {children}
      </AdminNav>
    </div>
  );
}
