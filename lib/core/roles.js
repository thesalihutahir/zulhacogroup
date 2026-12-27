import { expand, RESTRICTED, CAP_KEYS } from "./capabilities.js";

export const ALL_DIVISIONS = ["prints", "multimedia", "apparel", "aid"]; // update when a new division is added
export const PROTECTED_UID_DEFAULT = "dRZsmvwKwPZLovISnxguOox4ziv2";
const notSystem = CAP_KEYS.filter((k) => !k.startsWith("system:"));

/** What the technical side of the company may do: accounts, roles, settings, security and system health. No money, orders or customers. */
export const TECHNICAL_CAPS = [
  "users:view",
  "users:assign_roles",
  "users:manage_staff",
  "roles:manage",
  "settings:edit",
  "activity:view",
  "system:view",
  "system:manage",
];
/** Capabilities that move or approve money. Roles holding any of them are business roles: once a CEO exists, only the CEO assigns them. */
export const MONEY_CAPS = new Set([
  "payroll:prepare",
  "payroll:approve",
  "payroll:disburse",
  "payroll:view_all",
  "finance:journals_post",
  "finance:expenses_approve",
  "finance:periods_close",
  "finance:budgets_manage",
  "payments:record",
  "payments:refund",
  "invoices:void",
  "quotes:approve",
  "quotes:approve_executive",
  "inventory:purchase_approve",
  "donations:manage",
  "settings:business",
  "finance:assets",
  "finance:loans",
  "finance:bills",
  "finance:owners",
  "finance:cash",
  "finance:reconcile",
]);
export const isMoneyRole = (role) => !!role && role.capabilities.some((c) => MONEY_CAPS.has(c));
const r = (id, name, scope, caps, description) => ({
  id,
  name,
  scope,
  capabilities: expand(caps),
  builtin: true,
  locked: true,
  description,
});

/** What the CEO does not do alone. Money moves only through a second person (Finance prepares or releases, the CEO approves),
 *  and the CEO is not given tasks: they assign work, they are not on the task list. */
export const CEO_HELD_BACK = [
  // Quotes are sent by Sales only (21 Dec 2026).
  "quotes:create",
  "payroll:prepare",
  "payroll:disburse",
  "finance:periods_close",
  "finance:journals_post",
  "finance:budgets_manage",
  "payments:record",
  "payments:refund",
  "invoices:void",
  "finance:assets",
  "finance:loans",
  "finance:bills",
  "finance:owners",
  "finance:cash",
  "finance:reconcile",
  "inventory:count",
  "tasks:view_own",
];
/** Built-in roles. They live in code, cannot be edited or deleted. scope "group" = applies everywhere; "division" = per assigned division. */
export const BUILTIN_ROLES = Object.fromEntries(
  [
    r(
      "super_admin",
      "Super Admin",
      "group",
      TECHNICAL_CAPS,
      "Technical owner: accounts, roles, settings, security and system health. No access to money, orders, customers or payroll, and never listed as staff."
    ),
    r(
      "technical_lead",
      "Technical Lead",
      "group",
      [
        "users:view",
        "users:manage_staff",
        "settings:edit",
        "activity:view",
        "system:view",
        "system:manage",
        "tasks:view_own",
      ],
      "Runs the website and internal system day to day: staff logins, technical settings, system health and the activity log."
    ),
    r(
      "technical_support",
      "Technical Support",
      "group",
      ["users:view", "activity:view", "system:view", "tasks:view_own"],
      "Helps staff with sign-in and devices, watches system health and reads the activity log."
    ),
    r(
      "ceo",
      "CEO",
      "group",
      [...notSystem.filter((k) => !CEO_HELD_BACK.includes(k))],
      "Executive oversight of every division, approvals and role assignment. Moves no money alone: payments, refunds, voids, journals, budgets and pay runs are prepared or released by Finance, and the CEO approves."
    ),
    r(
      "cfo",
      "CFO",
      "group",
      [
        "finance:*",
        "payroll:*",
        "settings:business",
        "invoices:*",
        "payments:*",
        "quotes:approve",
        "quotes:approve_executive",
        "quotes:pricing",
        "customers:view",
        "reports:*",
        "donations:*",
        "inventory:purchase_approve",
        "hr:staff_view",
        "activity:view",
        "governance:*",
      ],
      "Group finance, payroll, invoices and executive approvals. Does not work the request queue and is not given tasks."
    ),
    r(
      "accountant",
      "Accountant",
      "group",
      [
        "finance:ledger_view",
        "finance:journals_post",
        "finance:reports_view",
        "finance:expenses_submit",
        "finance:assets",
        "finance:loans",
        "finance:bills",
        "finance:owners",
        "finance:cash",
        "finance:reconcile",
        "inventory:count",
        "invoices:view",
        "invoices:create",
        "payments:view",
        "payments:record",
        "payroll:view_all",
        "payroll:prepare",
        "reports:view_group",
        "reports:view_division",
        "customers:view",
        "inventory:view",
        "donations:view",
        "governance:filings",
        "activity:view",
        "tasks:view_own",
      ],
      "Keeps the books for the Group and every division: records payments and expenses, posts journals, prepares pay runs and the monthly books. Approves nothing and cannot void, refund or close a month; those stay with the CFO."
    ),
    r(
      "cmo",
      "CMO",
      "group",
      ["marketing:*", "content:*", "customers:view", "reports:view_group", "reports:view_division"],
      "Group marketing and website content. Does not work the request queue and is not given tasks."
    ),
    r(
      "coo",
      "COO",
      "group",
      [
        "orders:view",
        "inventory:view",
        "customers:view",
        "tasks:view_all",
        "reports:view_group",
        "reports:view_division",
        "hr:staff_view",
        "activity:view",
      ],
      "Oversees how work gets done across the Group: orders, stock, staff and reports. Like the other chiefs, does not work the request queue and is not given tasks unless also holding a working role."
    ),
    r(
      "division_head",
      "Division Head",
      "division",
      [
        "requests:*",
        "quotes:approve",
        "quotes:pricing",
        "orders:*",
        "invoices:view",
        "invoices:create",
        "payments:view",
        "customers:view",
        "customers:edit",
        "content:edit",
        "content:publish",
        "marketing:view",
        "tasks:*",
        "reports:view_division",
        "reports:submit",
        "inventory:*",
        "hr:staff_view",
        "hr:leave_approve",
        "finance:expenses_submit",
        "donations:view",
        "users:view",
      ],
      "Runs one division."
    ),
    r(
      "division_finance",
      "Division Finance",
      "division",
      [
        "invoices:*",
        "payments:view",
        "payments:record",
        "finance:ledger_view",
        "finance:expenses_submit",
        "reports:view_division",
        "requests:view",
        "orders:view",
        "customers:view",
        "tasks:view_own",
      ],
      "Payments and invoices for one division."
    ),
    r(
      "division_marketing",
      "Division Marketing",
      "division",
      [
        "marketing:view",
        "marketing:campaigns",
        "marketing:testimonials",
        "marketing:seo",
        "content:edit",
        "reports:view_division",
        "requests:view",
        "customers:view",
        "tasks:view_own",
      ],
      "Marketing for one division."
    ),
    r(
      "operations",
      "Operations",
      "division",
      [
        "orders:view",
        "orders:edit",
        "requests:view",
        "inventory:view",
        "inventory:edit",
        "inventory:count",
        "tasks:view_all",
        "tasks:assign",
        "tasks:view_own",
      ],
      "Production and delivery for one division."
    ),
    r(
      "sales_support",
      "Sales and Support",
      "division",
      [
        "requests:view",
        "requests:create",
        "requests:edit",
        "requests:assign",
        "quotes:create",
        "customers:view",
        "customers:edit",
        "orders:view",
        "orders:handover",
        "invoices:view",
        "payments:take",
        "tasks:view_own",
      ],
      "The front desk for one division: takes new jobs, sends quotes, takes cash and bank payments, gives the receipt and hands finished jobs over. Cannot delete, refund or correct money."
    ),
    r(
      "creative",
      "Creative",
      "division",
      ["requests:view", "orders:view", "orders:edit", "content:edit", "tasks:view_own"],
      "Design proofs and creative work for one division."
    ),
    r(
      "content_editor",
      "Content Editor",
      "division",
      ["content:edit", "tasks:view_own"],
      "Writes website content (drafts) for one division."
    ),
    r(
      "staff",
      "Staff",
      "division",
      ["tasks:view_own"],
      "A team member in one or more divisions (or all). Sees own tasks, own pay and own profile."
    ),
  ].map((x) => [x.id, x])
);

const LEGACY = { group_admin: "ceo", finance: "cfo", division_manager: "division_head" };
const SCOPED_LEGACY = ["division_manager", "sales_support"];

export function rolesMapWith(custom = []) {
  return {
    ...Object.fromEntries(
      custom.map((x) => [x.id, { ...x, capabilities: expand(x.capabilities || []), builtin: false }])
    ),
    ...BUILTIN_ROLES,
  };
}

/** Turn a stored staff document (new or legacy shape) into a normalised staff object. */
export function normalizeStaff(uid, d = {}, protectedUid = PROTECTED_UID_DEFAULT) {
  if (uid === protectedUid) {
    return {
      uid,
      email: d.email || null,
      name: d.name || "Super Admin",
      title: d.title || "Super Admin",
      photo: d.photo || null,
      googlePhoto: d.googlePhoto || null,
      active: true,
      protected: true,
      assignments: [{ roleId: "super_admin", divisions: ["*"] }],
    };
  }
  let assignments = Array.isArray(d.assignments) ? d.assignments : null;
  if (!assignments) {
    assignments = (d.roles || []).map((role) => ({
      roleId: LEGACY[role] || role,
      divisions: SCOPED_LEGACY.includes(role) ? d.divisions || [] : [],
    }));
    for (const a of assignments)
      if (BUILTIN_ROLES[a.roleId]?.scope === "division" && !a.divisions.length && d.divisions?.length)
        a.divisions = d.divisions;
  }
  // "Staff" used to be group-wide; people given it before it became per-division count as all divisions.
  assignments = assignments.map((a) =>
    a.roleId === "staff" && !(a.divisions || []).length ? { ...a, divisions: ["*"] } : a
  );
  return { ...d, uid, assignments, active: d.active !== false, protected: false };
}

const grants = (role, cap) => !!role && role.capabilities.includes(cap);

/** can(staff, "quotes:approve", "prints"). With no division: true if granted anywhere (used for menus). */
export function can(staff, cap, division = null, rolesMap = BUILTIN_ROLES) {
  if (!staff || staff.active === false) return false;
  // The protected account is the technical owner: it holds exactly the Super Admin role, nothing more.
  for (const a of staff.assignments || []) {
    const role = rolesMap[a.roleId] || BUILTIN_ROLES[a.roleId];
    if (!grants(role, cap)) continue;
    if (role.scope === "group") return true;
    const divs = a.divisions || [];
    if (!division || division === "group") {
      if (divs.length) return true;
      continue;
    }
    if (divs.includes("*") || divs.includes(division)) return true;
  }
  return false;
}
/** Divisions where the staff member holds a capability. null = all divisions. */
export function visibleDivisions(staff, cap, rolesMap = BUILTIN_ROLES) {
  if (!staff || staff.active === false) return [];
  const out = new Set();
  for (const a of staff.assignments || []) {
    const role = rolesMap[a.roleId] || BUILTIN_ROLES[a.roleId];
    if (!grants(role, cap)) continue;
    if (role.scope === "group" || (a.divisions || []).includes("*")) return null;
    (a.divisions || []).forEach((d) => out.add(d));
  }
  return [...out];
}
export const hasRole = (staff, id) =>
  !!staff && (staff.protected ? id === "super_admin" : (staff.assignments || []).some((a) => a.roleId === id));
export const isSuper = (staff) => !!staff && (staff.protected || hasRole(staff, "super_admin"));
/** Technical-only accounts (the Super Admin) are not employees: never on the staff directory, payroll, approvals or work queues. */
export const isSystemAccount = (staff) =>
  !!staff &&
  (staff.protected ||
    ((staff.assignments || []).length > 0 && (staff.assignments || []).every((a) => a.roleId === "super_admin")));
export const roleLabel = (id, map = BUILTIN_ROLES) => map[id]?.name || id;

function roleOk(actor, role, divisions, map) {
  // every capability in the role must be held by the actor for every division the role would cover
  const divs = divisions.includes("*") ? ALL_DIVISIONS : divisions;
  const targets = role.scope === "group" ? [null] : divs.length ? divs : [];
  if (!targets.length) return false;
  return role.capabilities.every((cap) => !RESTRICTED.has(cap) && targets.every((d) => can(actor, cap, d, map)));
}

/** May `actor` give `roleId` (for `divisions`) to the user `target`?
 *  opts.ceoExists: once an active CEO exists, roles that move or approve money are the CEO's to give, not the technical Super Admin's. */
export function canAssignRole(actor, roleId, divisions, target, map = BUILTIN_ROLES, opts = {}) {
  if (!actor || actor.active === false) return { ok: false, reason: "Not permitted." };
  if (target?.protected) return { ok: false, reason: "The protected Super Admin cannot be changed by anyone." };
  const role = map[roleId];
  if (!role) return { ok: false, reason: "Unknown role." };
  if (isSuper(actor) && !hasRole(actor, "ceo")) {
    if ((roleId === "ceo" || isMoneyRole(role)) && opts.ceoExists !== false)
      return {
        ok: false,
        reason:
          "Roles that handle money or approvals are given by the CEO. The Super Admin can only set up the first CEO.",
      };
    return { ok: true };
  }
  if (isSuper(actor)) return { ok: true };
  if (roleId === "super_admin" || roleId === "ceo")
    return { ok: false, reason: "Only the Super Admin can give this role." };
  if (hasRole(actor, "ceo")) {
    if (target && (hasRole(target, "ceo") || isSuper(target)))
      return { ok: false, reason: "The CEO cannot change a CEO or Super Admin." };
    return { ok: true };
  }
  if (!can(actor, "users:assign_roles", null, map)) return { ok: false, reason: "You cannot assign roles." };
  if (!roleOk(actor, role, divisions || [], map))
    return {
      ok: false,
      reason: "You can only assign roles whose permissions you already hold, within your own divisions.",
    };
  return { ok: true };
}
/** May `actor` edit/deactivate this user at all? Mirrors the ceiling: nobody can touch someone above them. */
export function canManageUser(actor, target, map = BUILTIN_ROLES) {
  if (!actor || actor.active === false) return { ok: false, reason: "Not permitted." };
  if (target?.protected) return { ok: false, reason: "The protected Super Admin cannot be changed by anyone." };
  if (target?.uid && actor.uid === target.uid && !isSuper(actor))
    return { ok: false, reason: "You cannot change your own access." };
  if (isSuper(actor) && !hasRole(actor, "ceo")) {
    const business = (target?.assignments || []).some(
      (a) => a.roleId === "ceo" || isMoneyRole(map[a.roleId] || BUILTIN_ROLES[a.roleId])
    );
    return business
      ? {
          ok: false,
          reason:
            "This person holds a business role that handles money or approvals. Ask the CEO to change their access.",
        }
      : { ok: true };
  }
  if (isSuper(actor)) return { ok: true };
  if (hasRole(actor, "ceo"))
    return isSuper(target) || hasRole(target, "ceo")
      ? { ok: false, reason: "The CEO cannot change a CEO or Super Admin." }
      : { ok: true };
  if (!can(actor, "users:manage_staff", null, map)) return { ok: false, reason: "You cannot manage staff." };
  for (const a of target.assignments || [])
    if (!canAssignRole(actor, a.roleId, a.divisions, null, map).ok)
      return { ok: false, reason: "This person holds a role above your level." };
  return { ok: true };
}
/** May `actor` create/edit a custom role with these capabilities? */
export function canDefineRole(actor, caps, scope, map = BUILTIN_ROLES) {
  if (!actor || actor.active === false) return { ok: false, reason: "Not permitted." };
  if (isSuper(actor)) return { ok: true };
  if (!can(actor, "roles:manage", null, map)) return { ok: false, reason: "You cannot manage roles." };
  for (const cap of caps) {
    if (RESTRICTED.has(cap)) return { ok: false, reason: "Only the Super Admin can include system permissions." };
    if (!can(actor, cap, null, map))
      return { ok: false, reason: `You cannot grant a permission you do not hold (${cap}).` };
  }
  return { ok: true };
}
