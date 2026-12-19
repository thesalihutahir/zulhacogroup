import { ADMIN_NAV, hubOf } from "@/lib/nav";
import { can } from "@/lib/rbac";
import { roleLabel, isSystemAccount } from "@/lib/core/roles.js";
import AdminNav from "./AdminNav";
import { photoOf } from "@/lib/core/avatar.js";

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
    hub: hubOf({ section }),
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
        me={{
          name: staff.name || staff.email || "Staff",
          roles,
          isProtected: !!staff.protected,
          employee: !system,
          photo: photoOf(staff),
        }}
        canCreate={can(staff, "requests:create")}
      >
        {children}
      </AdminNav>
    </div>
  );
}
