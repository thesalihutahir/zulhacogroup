import test from "node:test";
import assert from "node:assert/strict";
import {
  BUILTIN_ROLES,
  can,
  normalizeStaff,
  canAssignRole,
  canManageUser,
  canDefineRole,
  visibleDivisions,
  rolesMapWith,
  PROTECTED_UID_DEFAULT,
  isSystemAccount,
  isMoneyRole,
} from "../lib/core/roles.js";
import { approvalRequirement, evaluateApproval } from "../lib/core/approvals.js";

const P = PROTECTED_UID_DEFAULT;
const staff = (uid, assignments, extra = {}) => ({ uid, active: true, assignments, ...extra });
const sup = normalizeStaff(P, {});
const ceo = staff("ceo1", [{ roleId: "ceo", divisions: [] }]);
const cfo = staff("cfo1", [{ roleId: "cfo", divisions: [] }]);
const headPrints = staff("h1", [{ roleId: "division_head", divisions: ["prints"] }]);
const salesApparel = staff("s1", [{ roleId: "sales_support", divisions: ["apparel"] }]);

test("protected super admin is technical only and always active", () => {
  const broken = normalizeStaff(P, { active: false, roles: [] });
  assert.equal(broken.active, true);
  for (const cap of [
    "system:manage",
    "system:view",
    "users:manage_staff",
    "roles:manage",
    "settings:edit",
    "activity:view",
  ])
    assert.ok(can(broken, cap), cap);
  for (const cap of [
    "quotes:approve_executive",
    "quotes:approve",
    "payroll:disburse",
    "payroll:view_all",
    "requests:view",
    "orders:view",
    "invoices:view",
    "finance:ledger_view",
    "customers:view",
    "donations:view",
    "settings:business",
    "hr:leave_approve",
    "tasks:view_own",
  ])
    assert.ok(!can(broken, cap, "aid"), cap);
  assert.deepEqual(visibleDivisions(broken, "requests:view"), []);
  assert.ok(isSystemAccount(broken));
  assert.ok(!isSystemAccount(ceo) && !isSystemAccount(staff("tl", [{ roleId: "technical_lead", divisions: [] }])));
});
test("technical roles exist for the technical team and hold no business permissions", () => {
  const tl = staff("tl", [{ roleId: "technical_lead", divisions: [] }]),
    ts = staff("ts", [{ roleId: "technical_support", divisions: [] }]);
  assert.ok(can(tl, "system:manage") && can(tl, "settings:edit") && can(tl, "users:manage_staff"));
  assert.ok(can(ts, "system:view") && !can(ts, "system:manage") && !can(ts, "settings:edit"));
  for (const x of [tl, ts])
    for (const cap of ["requests:view", "payments:view", "payroll:view_all", "roles:manage"])
      assert.ok(!can(x, cap), cap);
  assert.ok(
    !isMoneyRole(BUILTIN_ROLES.technical_lead) &&
      !isMoneyRole(BUILTIN_ROLES.super_admin) &&
      isMoneyRole(BUILTIN_ROLES.cfo)
  );
});
test("division scoped roles only work in their divisions", () => {
  assert.ok(can(headPrints, "quotes:approve", "prints"));
  assert.ok(!can(headPrints, "quotes:approve", "apparel"));
  assert.ok(can(headPrints, "quotes:approve")); // menu check (any division)
  assert.deepEqual(visibleDivisions(headPrints, "requests:view"), ["prints"]);
  assert.equal(visibleDivisions(ceo, "requests:view"), null);
});
test("legacy staff documents still work", () => {
  const legacy = normalizeStaff("u9", {
    roles: ["super_admin", "group_admin", "finance"],
    divisions: [],
    active: true,
  });
  assert.ok(can(legacy, "requests:view", "prints"));
  const dm = normalizeStaff("u8", { roles: ["division_manager"], divisions: ["aid"] });
  assert.ok(can(dm, "quotes:approve", "aid") && !can(dm, "quotes:approve", "prints"));
});
test("nobody can touch the protected super admin", () => {
  for (const actor of [ceo, cfo, headPrints, sup]) {
    assert.equal(canAssignRole(actor, "staff", [], sup).ok, false);
    assert.equal(canManageUser(actor, sup).ok, false);
  }
});
test("CEO can assign everything except CEO and Super Admin roles, and cannot touch CEO/Super Admin users", () => {
  const target = staff("t", [{ roleId: "staff", divisions: [] }]);
  assert.ok(canAssignRole(ceo, "cfo", [], target).ok);
  assert.ok(canAssignRole(ceo, "division_head", ["aid"], target).ok);
  assert.ok(!canAssignRole(ceo, "ceo", [], target).ok);
  assert.ok(!canAssignRole(ceo, "super_admin", [], target).ok);
  assert.ok(!canManageUser(ceo, ceo2()).ok);
  function ceo2() {
    return staff("ceo2", [{ roleId: "ceo", divisions: [] }]);
  }
  assert.ok(canManageUser(ceo, target).ok);
});
test("super admin sets up the first CEO; after that, money roles are the CEO's to give", () => {
  const x = staff("x", []);
  assert.ok(canAssignRole(sup, "ceo", [], x, BUILTIN_ROLES, { ceoExists: false }).ok);
  assert.ok(!canAssignRole(sup, "ceo", [], x, BUILTIN_ROLES, { ceoExists: true }).ok);
  assert.ok(!canAssignRole(sup, "ceo", [], x).ok); // unknown: fail safe
  assert.ok(!canAssignRole(sup, "cfo", [], x, BUILTIN_ROLES, { ceoExists: true }).ok);
  assert.ok(!canAssignRole(sup, "division_head", ["prints"], x, BUILTIN_ROLES, { ceoExists: true }).ok); // approves quotes
  assert.ok(canAssignRole(sup, "sales_support", ["prints"], x, BUILTIN_ROLES, { ceoExists: true }).ok);
  assert.ok(canAssignRole(sup, "technical_lead", [], x, BUILTIN_ROLES, { ceoExists: true }).ok);
  assert.ok(!canManageUser(sup, cfo).ok && !canManageUser(sup, ceo).ok); // cannot change people in money roles
  assert.ok(canManageUser(sup, salesApparel).ok);
  assert.ok(canAssignRole(ceo, "cfo", [], x, BUILTIN_ROLES, { ceoExists: true }).ok); // the CEO can
});
test("delegation ceiling: no one can hand out more than they hold", () => {
  const delegator = staff("d1", [
    { roleId: "division_head", divisions: ["prints"] },
    { roleId: "creative", divisions: ["prints"] },
  ]);
  // division_head does not hold users:assign_roles
  assert.ok(!canAssignRole(delegator, "sales_support", ["prints"], null).ok);
  const map = rolesMapWith([
    {
      id: "hr_lead",
      name: "HR Lead",
      scope: "group",
      capabilities: ["users:assign_roles", "users:manage_staff", "hr:staff_view", "tasks:view_own"],
    },
  ]);
  const hr = staff("hr1", [{ roleId: "hr_lead", divisions: [] }]);
  assert.ok(canAssignRole(hr, "staff", ["prints"], null, map).ok); // staff caps ⊆ hr caps
  assert.ok(!canAssignRole(hr, "staff", [], null, map).ok); // Staff is per division: a division (or All) is required
  assert.ok(!canAssignRole(hr, "cfo", [], null, map).ok); // cfo caps ⊄ hr caps
  assert.ok(!canAssignRole(hr, "super_admin", [], null, map).ok);
});
test("custom roles: restricted caps only by super admin; others limited to own caps", () => {
  assert.ok(canDefineRole(sup, ["system:manage"], "group").ok);
  assert.ok(!canDefineRole(ceo, ["system:view"], "group").ok);
  assert.ok(canDefineRole(ceo, ["requests:view", "payroll:view_all"], "group").ok);
  assert.ok(!canDefineRole(cfo, ["requests:view"], "group").ok); // cfo lacks roles:manage
});
test("approval tiers: up to ₦50m one approver, above that two executives", () => {
  assert.equal(approvalRequirement(50_000_000).levels, 1);
  assert.equal(approvalRequirement(50_000_001).levels, 2);
  const q = { total: 4_000_000, createdBy: "s1", approvals: [] };
  assert.ok(evaluateApproval({ quote: q, division: "prints", actor: headPrints }).ok);
  assert.ok(!evaluateApproval({ quote: q, division: "apparel", actor: headPrints }).ok);
  assert.ok(!evaluateApproval({ quote: q, division: "prints", actor: salesApparel }).ok);
  const big = { total: 80_000_000, createdBy: "s1", approvals: [] };
  assert.ok(!evaluateApproval({ quote: big, division: "prints", actor: headPrints }).ok);
  const first = evaluateApproval({ quote: big, division: "prints", actor: ceo });
  assert.ok(first.ok && first.completes === false);
  const afterFirst = { ...big, approvals: [{ uid: "ceo1" }] };
  assert.ok(!evaluateApproval({ quote: afterFirst, division: "prints", actor: ceo }).ok); // same person twice
  assert.ok(!evaluateApproval({ quote: afterFirst, division: "prints", actor: sup }).ok); // the technical Super Admin does not approve
  const second = evaluateApproval({ quote: afterFirst, division: "prints", actor: cfo }); // the CFO completes it
  assert.ok(second.ok && second.completes);
});
test("creator cannot be an approver above the limit unless allowed", () => {
  const big = { total: 90_000_000, createdBy: "cfo1", approvals: [] };
  assert.ok(!evaluateApproval({ quote: big, division: "aid", actor: cfo }).ok);
  assert.ok(evaluateApproval({ quote: big, division: "aid", actor: cfo, settings: { allowSelfApproval: true } }).ok);
});
test("built-in roles only reference real capabilities", () => {
  for (const r of Object.values(BUILTIN_ROLES)) assert.ok(r.capabilities.length > 0, r.id);
});
test("Staff is per division; older group-wide Staff counts as all divisions", () => {
  assert.equal(BUILTIN_ROLES.staff.scope, "division");
  const old = normalizeStaff("u9", { assignments: [{ roleId: "staff", divisions: [] }] });
  assert.deepEqual(old.assignments[0].divisions, ["*"]);
  assert.ok(can(old, "tasks:view_own", "apparel"));
  const printsOnly = normalizeStaff("u10", { assignments: [{ roleId: "staff", divisions: ["prints"] }] });
  assert.ok(can(printsOnly, "tasks:view_own", "prints"));
  assert.ok(!can(printsOnly, "tasks:view_own", "apparel"));
});

test("executives see only what they answer for", () => {
  const cmo = staff("cmo1", [{ roleId: "cmo", divisions: [] }]);
  const coo = staff("coo1", [{ roleId: "coo", divisions: [] }]);
  assert.ok(can(coo, "orders:view", "prints") && can(coo, "inventory:view", "aid") && !can(coo, "orders:edit", "prints"));
  for (const x of [cfo, cmo, coo]) {
    assert.ok(!can(x, "requests:view"), "no request queue");
    assert.ok(!can(x, "tasks:view_own"), "not given tasks");
  }
  assert.ok(!can(cmo, "tasks:assign"));
  assert.ok(can(cfo, "quotes:approve_executive") && can(cfo, "invoices:view"));
  assert.ok(can(cmo, "marketing:campaigns") && can(cmo, "content:publish"));
  // A CFO who also holds a working role can be given tasks in that division only.
  const cfoAndOps = staff("c2", [
    { roleId: "cfo", divisions: [] },
    { roleId: "operations", divisions: ["prints"] },
  ]);
  assert.ok(can(cfoAndOps, "tasks:view_own", "prints") && !can(cfoAndOps, "tasks:view_own", "apparel"));
});

test("the CEO oversees everything but moves no money alone", () => {
  for (const cap of ["requests:view", "orders:view", "tasks:view_all", "tasks:assign", "finance:ledger_view"])
    assert.ok(can(ceo, cap), cap);
  for (const cap of ["payroll:approve", "quotes:approve_executive", "finance:expenses_approve"])
    assert.ok(can(ceo, cap), `approves: ${cap}`);
  for (const cap of [
    "payments:record",
    "payments:refund",
    "invoices:void",
    "finance:journals_post",
    "finance:budgets_manage",
    "payroll:prepare",
    "payroll:disburse",
    "tasks:view_own",
  ])
    assert.ok(!can(ceo, cap), `held back: ${cap}`);
});

test("division staff stay inside their own division", () => {
  const opsPrints = staff("o1", [{ roleId: "operations", divisions: ["prints"] }]);
  for (const d of ["apparel", "multimedia", "aid"]) {
    assert.ok(!can(opsPrints, "orders:view", d));
    assert.ok(!can(opsPrints, "reports:view_division", d));
  }
  assert.deepEqual(visibleDivisions(opsPrints, "orders:view"), ["prints"]);
  assert.ok(!can(opsPrints, "reports:view_group"));
});

test("the accountant keeps the books but approves nothing", () => {
  const acc = staff("a1", [{ roleId: "accountant", divisions: [] }]);
  for (const cap of [
    "finance:journals_post",
    "payments:record",
    "payroll:prepare",
    "finance:reports_view",
    "invoices:create",
  ])
    assert.ok(can(acc, cap, "prints"), cap);
  for (const cap of [
    "finance:expenses_approve",
    "payroll:approve",
    "payroll:disburse",
    "payments:refund",
    "invoices:void",
    "finance:periods_close",
    "quotes:approve",
    "requests:view",
  ])
    assert.ok(!can(acc, cap), `not: ${cap}`);
  assert.ok(isMoneyRole(BUILTIN_ROLES.accountant)); // so only the CEO can give it
});
