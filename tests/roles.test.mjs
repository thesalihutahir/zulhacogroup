import test from "node:test";
import assert from "node:assert/strict";
import { BUILTIN_ROLES, can, normalizeStaff, canAssignRole, canManageUser, canDefineRole, visibleDivisions, rolesMapWith, PROTECTED_UID_DEFAULT } from "../lib/core/roles.js";
import { approvalRequirement, evaluateApproval } from "../lib/core/approvals.js";

const P = PROTECTED_UID_DEFAULT;
const staff = (uid, assignments, extra = {}) => ({ uid, active: true, assignments, ...extra });
const sup = normalizeStaff(P, {});
const ceo = staff("ceo1", [{ roleId: "ceo", divisions: [] }]);
const cfo = staff("cfo1", [{ roleId: "cfo", divisions: [] }]);
const headPrints = staff("h1", [{ roleId: "division_head", divisions: ["prints"] }]);
const salesApparel = staff("s1", [{ roleId: "sales_support", divisions: ["apparel"] }]);

test("protected super admin can do anything and is always active", () => {
  const broken = normalizeStaff(P, { active: false, roles: [] });
  assert.equal(broken.active, true);
  for (const cap of ["system:manage", "quotes:approve_executive", "payroll:disburse"]) assert.ok(can(broken, cap, "aid"));
});
test("division scoped roles only work in their divisions", () => {
  assert.ok(can(headPrints, "quotes:approve", "prints"));
  assert.ok(!can(headPrints, "quotes:approve", "apparel"));
  assert.ok(can(headPrints, "quotes:approve")); // menu check (any division)
  assert.deepEqual(visibleDivisions(headPrints, "requests:view"), ["prints"]);
  assert.equal(visibleDivisions(ceo, "requests:view"), null);
});
test("legacy staff documents still work", () => {
  const legacy = normalizeStaff("u9", { roles: ["super_admin", "group_admin", "finance"], divisions: [], active: true });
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
  function ceo2() { return staff("ceo2", [{ roleId: "ceo", divisions: [] }]); }
  assert.ok(canManageUser(ceo, target).ok);
});
test("super admin can assign any role, including CEO", () => {
  assert.ok(canAssignRole(sup, "ceo", [], staff("x", [])).ok);
});
test("delegation ceiling: no one can hand out more than they hold", () => {
  const delegator = staff("d1", [{ roleId: "division_head", divisions: ["prints"] }, { roleId: "creative", divisions: ["prints"] }]);
  // division_head does not hold users:assign_roles
  assert.ok(!canAssignRole(delegator, "sales_support", ["prints"], null).ok);
  const map = rolesMapWith([{ id: "hr_lead", name: "HR Lead", scope: "group", capabilities: ["users:assign_roles", "users:manage_staff", "hr:staff_view", "tasks:view_own"] }]);
  const hr = staff("hr1", [{ roleId: "hr_lead", divisions: [] }]);
  assert.ok(canAssignRole(hr, "staff", [], null, map).ok);        // staff caps ⊆ hr caps
  assert.ok(!canAssignRole(hr, "cfo", [], null, map).ok);          // cfo caps ⊄ hr caps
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
  assert.ok(!evaluateApproval({ quote: afterFirst, division: "prints", actor: ceo }).ok);            // same person twice
  const second = evaluateApproval({ quote: afterFirst, division: "prints", actor: sup });             // super admin counts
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
