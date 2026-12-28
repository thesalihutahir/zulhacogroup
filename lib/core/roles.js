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
  "payments:refund_approve",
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

/** What the CEO does not do alone. Pay moves only through a second person (their own transfers and refunds: core/transfers.js),
 *  and the CEO is not given tasks: they assign work, they are not on the task list. */
export const CEO_HELD_BACK = [
  // Quotes are sent by the Front Desk and the COO.
  "quotes:create",
  "payroll:prepare",
  "payroll:disburse",
  "finance:periods_close",
  "finance:journals_post",
  "finance:budgets_manage",
  "payments:take",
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
      "ceo",
      "CEO",
      "group",
      [...notSystem.filter((k) => !CEO_HELD_BACK.includes(k))],
      "Sees everything. Sends and approves transfers, approves refunds and price cuts. Cannot record payments."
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
        "mail:use",
      ],
      "Sees all money, prepares and approves transfers, closes months and sets up banks. Sends transfers and refunds alone, with their password."
    ),
    r(
      "coo",
      "COO",
      "group",
      [
        "requests:*",
        "quotes:create",
        "orders:*",
        "invoices:view",
        "customers:view",
        "customers:edit",
        "inventory:view",
        "inventory:edit",
        "inventory:count",
        "hr:*",
        "users:view",
        "users:manage_staff",
        "users:assign_roles",
        "reports:view_group",
        "reports:view_division",
        "activity:view",
        "mail:use",
      ],
      "Runs jobs, production and staff. Cannot approve transfers."
    ),
    r(
      "cmo",
      "CMO",
      "group",
      [
        "marketing:*",
        "content:*",
        "customers:view",
        "customers:edit",
        "quotes:pricing",
        "reports:view_group",
        "reports:view_division",
        "mail:use",
      ],
      "Customers, prices and the website's text. Cannot see payroll."
    ),
    r(
      "accountant",
      "Finance Officer",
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
        "payments:refund",
        "payroll:view_all",
        "payroll:prepare",
        "reports:view_group",
        "reports:view_division",
        "customers:view",
        "inventory:view",
        "donations:view",
        "governance:filings",
        "activity:view",
        "mail:use",
      ],
      "Matches the bank, records expenses, prepares transfers, refunds and payroll. Approves nothing."
    ),
    r(
      "sales_support",
      "Front Desk",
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
        "mail:use",
      ],
      "Customers, quotes, cash and bank payments, receipts and handing over. Cannot refund, delete, correct or see total money."
    ),
    r(
      "operations",
      "Production",
      "division",
      ["requests:view", "orders:view", "orders:edit", "inventory:view", "inventory:edit"],
      "Files, proofs and moving jobs on. Cannot see company money."
    ),
  ].map((x) => [x.id, x])
);

const LEGACY = { group_admin: "ceo", finance: "cfo", division_manager: "sales_support" };
/** Older names for a position that still exists. */
const RENAMED = { creative: "operations" };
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
  assignments = assignments.map((a) => (RENAMED[a.roleId] ? { ...a, roleId: RENAMED[a.roleId] } : a));
  return { ...d, uid, assignments, active: d.active !== false, protected: false };
}

/**
 * What a person can do, as plain switches (Settings > Staff and positions). A position sets them all; a switch turned
 * the other way for one person is kept on their record as `switches: { id: true | false }`.
 * `caps` = what the switch gives; `needs` = also given when it is on (never taken away); `off` = also taken when off.
 */
export const SWITCHES = [
  {
    id: "jobs",
    label: "Add customers and jobs",
    caps: ["requests:create", "requests:edit", "customers:edit"],
    needs: ["requests:view", "orders:view", "customers:view"],
  },
  {
    id: "quotes",
    label: "Send quotes at list price",
    caps: ["quotes:create"],
    needs: ["requests:view", "requests:edit"],
  },
  {
    id: "take",
    label: "Take payments and give receipts",
    caps: ["payments:take"],
    needs: ["orders:view", "invoices:view"],
    off: ["payments:record"],
  },
  { id: "handover", label: "Hand over jobs", caps: ["orders:handover"], needs: ["orders:view"] },
  {
    id: "money",
    label: "See the company’s total money",
    caps: ["finance:ledger_view"],
    needs: [],
    off: ["finance:reports_view"],
  },
  {
    id: "prepare",
    label: "Prepare transfers and refunds",
    caps: ["finance:expenses_submit", "payments:refund"],
    needs: ["payments:view"],
  },
  {
    id: "approve",
    label: "Approve transfers and refunds",
    caps: ["finance:expenses_approve", "payments:refund_approve"],
    needs: ["finance:expenses_submit", "payments:view"],
  },
  { id: "prices", label: "Change prices", caps: ["quotes:pricing"], needs: [] },
  {
    id: "produce",
    label: "Send proofs and move jobs on",
    caps: ["orders:edit"],
    needs: ["requests:view", "orders:view"],
  },
  { id: "bank", label: "Match the bank and count the cash", caps: ["finance:reconcile", "finance:cash"], needs: [] },
  { id: "payroll", label: "See and prepare payroll", caps: ["payroll:view_all", "payroll:prepare"], needs: [] },
  { id: "mail", label: "Use the shared email addresses", caps: ["mail:use"], needs: [] },
  { id: "website", label: "Change the website’s text", caps: ["content:edit", "content:publish"], needs: [] },
  {
    id: "staff",
    label: "Add and change staff",
    caps: ["users:manage_staff", "users:assign_roles"],
    needs: ["users:view"],
  },
];
const SWITCH = Object.fromEntries(SWITCHES.map((x) => [x.id, x]));
/** true / false when one of this person's own switches decides the permission; undefined = the position decides. */
function switched(staff, cap) {
  if (!staff.switches || staff.protected) return undefined;
  let on;
  for (const [id, v] of Object.entries(staff.switches)) {
    const x = SWITCH[id];
    if (!x) continue;
    if (v === false && (x.caps.includes(cap) || x.off?.includes(cap))) return false;
    if (v === true && (x.caps.includes(cap) || x.needs.includes(cap))) on = true;
  }
  return on;
}
/** Where a switch turned on for one person applies: everywhere they already work. null = every division. */
function placesOf(staff, rolesMap) {
  const out = new Set();
  for (const a of staff.assignments || []) {
    const role = rolesMap[a.roleId] || BUILTIN_ROLES[a.roleId];
    if (!role) continue;
    if (role.scope === "group" || (a.divisions || []).includes("*")) return null;
    (a.divisions || []).forEach((d) => out.add(d));
  }
  return [...out];
}

const grants = (role, cap) => !!role && role.capabilities.includes(cap);

/** can(staff, "quotes:approve", "prints"). With no division: true if granted anywhere (used for menus). */
export function can(staff, cap, division = null, rolesMap = BUILTIN_ROLES) {
  if (!staff || staff.active === false) return false;
  // The Email page: for the company's shared addresses, or for an address of their own.
  if (cap === "mail:open") return !!staff.mailName || can(staff, "mail:use", null, rolesMap);
  const own = switched(staff, cap);
  if (own === false) return false;
  if (own) {
    const at = placesOf(staff, rolesMap);
    if (!at || (!division || division === "group" ? at.length : at.includes(division))) return true;
  }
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
  const own = switched(staff, cap);
  if (own === false) return [];
  const at = own ? placesOf(staff, rolesMap) : [];
  if (!at) return null;
  const out = new Set(at);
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
    const business =
      (target?.assignments || []).some(
        (a) => a.roleId === "ceo" || isMoneyRole(map[a.roleId] || BUILTIN_ROLES[a.roleId])
      ) || SWITCHES.some((x) => target?.switches?.[x.id] === true && x.caps.some((c) => MONEY_CAPS.has(c)));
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
/** Is the switch on for this person? */
export const switchOn = (staff, x, map = BUILTIN_ROLES) => x.caps.every((c) => can(staff, c, null, map));

/** Only the switches that differ from what the person's positions give. */
export function ownSwitches(assignments, wanted = {}, map = BUILTIN_ROLES) {
  const plain = { active: true, assignments };
  return Object.fromEntries(
    SWITCHES.filter((x) => typeof wanted[x.id] === "boolean" && wanted[x.id] !== switchOn(plain, x, map)).map((x) => [
      x.id,
      wanted[x.id],
    ])
  );
}

/** May `actor` turn this switch on or off for someone? Same ceiling as giving a position. */
export function canSwitch(actor, id, on, assignments, map = BUILTIN_ROLES, opts = {}) {
  const x = SWITCH[id];
  if (!x || !actor || actor.active === false) return { ok: false, reason: "Unknown permission." };
  const caps = [...x.caps, ...(on ? x.needs : [])];
  if (on && (assignments || []).some((a) => a.roleId === "ceo") && caps.some((c) => CEO_HELD_BACK.includes(c)))
    return {
      ok: false,
      reason: `"${x.label}" stays off for the CEO: the CEO approves, and someone else does this part.`,
    };
  if (isSuper(actor) && !hasRole(actor, "ceo"))
    return caps.some((c) => MONEY_CAPS.has(c)) && opts.ceoExists !== false
      ? { ok: false, reason: `Only the CEO can change "${x.label}".` }
      : { ok: true };
  if (isSuper(actor) || hasRole(actor, "ceo")) return { ok: true };
  if (!can(actor, "users:assign_roles", null, map) || !caps.every((c) => can(actor, c, null, map)))
    return { ok: false, reason: `You cannot change "${x.label}": you do not hold it yourself.` };
  return { ok: true };
}
