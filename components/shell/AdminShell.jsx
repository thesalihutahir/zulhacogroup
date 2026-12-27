import { navItemsFor, sectionsFor } from "@/lib/nav";
import { can } from "@/lib/rbac";
import { roleLabel, isSystemAccount } from "@/lib/core/roles.js";
import AdminNav from "./AdminNav";
import { photoOf } from "@/lib/core/avatar.js";

export default function AdminShell({ staff, modules = {}, children }) {
  const system = isSystemAccount(staff);
  const items = navItemsFor(staff, modules, { can, system });
  const roles = staff.protected
    ? "Super Admin (protected)"
    : [...new Set((staff.assignments || []).map((a) => roleLabel(a.roleId, staff.map)))].join(", ") || "Staff";
  return (
    <div data-world="group">
      <AdminNav
        items={items.map(({ href, label, sub, icon }) => ({ href, label, sub, icon }))}
        sections={sectionsFor(items)}
        me={{ name: staff.name || staff.email || "Staff", roles, photo: photoOf(staff) }}
      >
        {children}
      </AdminNav>
    </div>
  );
}
