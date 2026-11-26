import { SCOPED_ROLES } from "./constants";

const ALL = ["super_admin", "group_admin", "finance", "division_manager", "sales_support", "content_editor"];
const PERMS = {
  "settings:write": ["super_admin"],
  "users:manage": ["super_admin", "group_admin"],
  "content:edit": ["super_admin", "group_admin", "division_manager", "content_editor"],
  "content:publish": ["super_admin", "group_admin", "division_manager"],
  "requests:read": ["super_admin", "group_admin", "finance", "division_manager", "sales_support"],
  "requests:write": ["super_admin", "group_admin", "division_manager", "sales_support"],
  "quotes:create": ["super_admin", "group_admin", "division_manager", "sales_support"],
  "orders:read": ["super_admin", "group_admin", "finance", "division_manager", "sales_support"],
  "orders:write": ["super_admin", "group_admin", "division_manager", "sales_support"],
  "payments:record": ["super_admin", "finance"],
  "reports:read": ["super_admin", "group_admin", "finance", "division_manager"],
  "activity:read": ["super_admin", "group_admin", "finance"],
  "customers:read": ["super_admin", "group_admin", "finance", "division_manager", "sales_support"],
  "donations:read": ["super_admin", "group_admin", "finance"],
};

/** can(staff, "requests:write", "prints"): scoped roles only apply to their assigned divisions. */
export function can(staff, perm, division = null) {
  if (!staff || !staff.active) return false;
  const allowed = PERMS[perm] || [];
  return (staff.roles || []).some((r) => {
    if (!allowed.includes(r)) return false;
    if (SCOPED_ROLES.includes(r) && division && division !== "group") return (staff.divisions || []).includes(division);
    return true;
  });
}
/** Divisions a staff member may see requests/orders for (null = all). */
export function visibleDivisions(staff, perm = "requests:read") {
  const global = (staff.roles || []).some((r) => (PERMS[perm] || []).includes(r) && !SCOPED_ROLES.includes(r));
  return global ? null : staff.divisions || [];
}
export function canApproveQuote(staff, quote, division, threshold, allowSelf = false) {
  if (!staff || !staff.active) return { ok: false, reason: "Not permitted" };
  const roles = staff.roles || [];
  const top = roles.some((r) => ["super_admin", "group_admin", "finance"].includes(r));
  const dm = roles.includes("division_manager") && (staff.divisions || []).includes(division);
  if (Number(quote.total) <= threshold) {
    return top || dm ? { ok: true } : { ok: false, reason: "Only a division manager, Group Admin, Finance or Super Admin can approve quotes." };
  }
  if (!top) return { ok: false, reason: "Quotes above the threshold need CEO/CFO (Group Admin, Finance or Super Admin) approval." };
  if (quote.createdBy === staff.uid && !allowSelf) return { ok: false, reason: "You cannot approve a quote you created above the threshold. Ask the other approver." };
  return { ok: true };
}
export const ALL_ROLES = ALL;
