import test from "node:test";
import assert from "node:assert/strict";
import {
  BUILTIN_ROLES,
  can,
  normalizeStaff,
  canAssignRole,
  canManageUser,
  canSwitch,
  ownSwitches,
  switchOn,
  SWITCHES,
  visibleDivisions,
  PROTECTED_UID_DEFAULT,
  isSystemAccount,
  isMoneyRole,
} from "../lib/core/roles.js";
import { needsDirector, evaluateApproval } from "../lib/core/approvals.js";

const P = PROTECTED_UID_DEFAULT;
const staff = (uid, assignments, extra = {}) => ({ uid, active: true, assignments, ...extra });
const sup = normalizeStaff(P, {});
const ceo = staff("ceo1", [{ roleId: "ceo", divisions: [] }]);
const cfo = staff("cfo1", [{ roleId: "cfo", divisions: [] }]);
const coo = staff("coo1", [{ roleId: "coo", divisions: [] }]);
const opsPrints = staff("o1", [{ roleId: "operations", divisions: ["prints"] }]);
const frontPrints = staff("s2", [{ roleId: "sales_support", divisions: ["prints"] }]);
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
  assert.ok(!isSystemAccount(ceo) && !isSystemAccount(coo));
});
test("the positions are the company's real ones", () => {
  assert.deepEqual(
    Object.values(BUILTIN_ROLES).map((r) => r.name),
    ["Super Admin", "CEO", "CFO", "COO", "CMO", "Finance Officer", "Front Desk", "Production"]
  );
  assert.ok(
    !isMoneyRole(BUILTIN_ROLES.super_admin) && !isMoneyRole(BUILTIN_ROLES.coo) && isMoneyRole(BUILTIN_ROLES.cfo)
  );
});
test("division scoped positions only work in their divisions", () => {
  assert.ok(can(frontPrints, "quotes:create", "prints"));
  assert.ok(!can(frontPrints, "quotes:create", "apparel"));
  assert.ok(can(frontPrints, "quotes:create")); // menu check (any division)
  assert.deepEqual(visibleDivisions(frontPrints, "requests:view"), ["prints"]);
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
  assert.ok(can(dm, "quotes:create", "aid") && !can(dm, "quotes:create", "prints"));
  // Creative is now part of Production.
  const art = normalizeStaff("u7", { assignments: [{ roleId: "creative", divisions: ["prints"] }] });
  assert.ok(can(art, "orders:edit", "prints") && !can(art, "finance:ledger_view"));
});
test("nobody can touch the protected super admin", () => {
  for (const actor of [ceo, cfo, coo, sup]) {
    assert.equal(canAssignRole(actor, "operations", ["prints"], sup).ok, false);
    assert.equal(canManageUser(actor, sup).ok, false);
  }
});
test("CEO can assign everything except CEO and Super Admin roles, and cannot touch CEO/Super Admin users", () => {
  const target = staff("t", [{ roleId: "operations", divisions: ["prints"] }]);
  assert.ok(canAssignRole(ceo, "cfo", [], target).ok);
  assert.ok(canAssignRole(ceo, "coo", [], target).ok);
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
  assert.ok(!canAssignRole(sup, "accountant", [], x, BUILTIN_ROLES, { ceoExists: true }).ok);
  assert.ok(canAssignRole(sup, "sales_support", ["prints"], x, BUILTIN_ROLES, { ceoExists: true }).ok);
  assert.ok(canAssignRole(sup, "operations", ["prints"], x, BUILTIN_ROLES, { ceoExists: true }).ok);
  assert.ok(!canManageUser(sup, cfo).ok && !canManageUser(sup, ceo).ok); // cannot change people in money roles
  assert.ok(canManageUser(sup, salesApparel).ok);
  assert.ok(canAssignRole(ceo, "cfo", [], x, BUILTIN_ROLES, { ceoExists: true }).ok); // the CEO can
});
test("delegation ceiling: no one can hand out more than they hold", () => {
  assert.ok(!canAssignRole(frontPrints, "operations", ["prints"], null).ok); // may not manage staff at all
  assert.ok(canAssignRole(coo, "operations", ["*"], null).ok); // Production is within what the COO holds
  assert.ok(!canAssignRole(coo, "operations", [], null).ok); // a division (or all) is required
  for (const id of ["cfo", "accountant", "ceo", "super_admin"]) assert.ok(!canAssignRole(coo, id, [], null).ok, id);
  // CFO and COO in one person may add a front desk.
  const both = staff("b", [
    { roleId: "cfo", divisions: [] },
    { roleId: "coo", divisions: [] },
  ]);
  assert.ok(canAssignRole(both, "sales_support", ["*"], null).ok);
  assert.ok(!canManageUser(both, both).ok); // but never change their own access
});
test("switches change one permission for one person, inside the same limits", () => {
  const x = (id) => SWITCHES.find((s) => s.id === id);
  const prints = [{ roleId: "sales_support", divisions: ["prints"] }];
  const on = (a, sw = {}) => SWITCHES.filter((s) => switchOn(staff("p", a, { switches: sw }), s)).map((s) => s.id);
  assert.deepEqual(on(prints), ["jobs", "quotes", "take", "handover", "mail"]);
  assert.deepEqual(on([{ roleId: "operations", divisions: ["prints"] }]), ["produce"]);

  // Off: gone everywhere, and what was not part of the switch stays.
  const noPay = staff("p", prints, { switches: { take: false } });
  assert.ok(!can(noPay, "payments:take", "prints") && can(noPay, "invoices:view", "prints"));
  assert.deepEqual(visibleDivisions(noPay, "payments:take"), []);
  // On: only where they already work.
  const maker = staff("p", prints, { switches: { produce: true } });
  assert.ok(can(maker, "orders:edit", "prints") && !can(maker, "orders:edit", "apparel"));
  assert.deepEqual(visibleDivisions(maker, "orders:edit"), ["prints"]);
  // Off beats on, and the technical owner's own rights never move.
  assert.ok(!can(staff("p", prints, { switches: { quotes: true, jobs: false } }), "requests:edit", "prints"));
  assert.ok(!can({ ...sup, switches: { money: true } }, "finance:ledger_view"));

  // Only what differs from the position is kept.
  assert.deepEqual(ownSwitches(prints, { take: true, quotes: false, money: true, nonsense: true }), {
    quotes: false,
    money: true,
  });

  // Who may turn them.
  assert.ok(canSwitch(ceo, "approve", true, prints).ok);
  assert.ok(!canSwitch(ceo, "take", true, [{ roleId: "ceo", divisions: [] }]).ok); // the CEO records no payments
  assert.ok(!canSwitch(sup, "approve", true, prints, BUILTIN_ROLES, { ceoExists: true }).ok);
  assert.ok(canSwitch(sup, "website", true, prints, BUILTIN_ROLES, { ceoExists: true }).ok);
  assert.ok(!canSwitch(coo, "money", true, prints).ok && canSwitch(coo, "produce", true, prints).ok);
  assert.ok(!canSwitch(frontPrints, "produce", true, prints).ok);
  assert.ok(x("approve").caps.every((c) => can(cfo, c)));
  // Someone given a money switch is the CEO's to change, like a money position.
  assert.ok(!canManageUser(sup, staff("p", prints, { switches: { approve: true } })).ok);
});
test("quotes: no amount limit; only a director approves a price cut", () => {
  const dirA = { uid: "d1", director: true },
    dirB = { uid: "d2", director: true };
  const plain = { overrideNeed: "none", approvals: [] };
  assert.ok(!needsDirector(plain, 2)); // Sales send it straight away, any amount
  const cut = { overrideNeed: "director", approvals: [] };
  assert.ok(needsDirector(cut, 2));
  assert.ok(!needsDirector(cut, 0)); // no director set up yet: nothing waits
  assert.ok(!evaluateApproval({ quote: cut, actor: coo, activeDirectors: 2 }).ok);
  const one = evaluateApproval({ quote: cut, actor: dirA, activeDirectors: 2 });
  assert.ok(one.ok && one.completes);
  const floor = { overrideNeed: "both", overrideReason: "Loyal client", approvals: [] };
  const first = evaluateApproval({ quote: floor, actor: dirA, activeDirectors: 2 });
  assert.ok(first.ok && !first.completes);
  const after = { ...floor, approvals: [{ uid: "d1", director: true }] };
  assert.ok(!evaluateApproval({ quote: after, actor: dirA, activeDirectors: 2 }).ok); // same person twice
  assert.ok(evaluateApproval({ quote: after, actor: dirB, activeDirectors: 2 }).completes);
  assert.ok(!evaluateApproval({ quote: { ...floor, overrideReason: "" }, actor: dirA, activeDirectors: 2 }).ok); // reason first
});
test("built-in roles only reference real capabilities", () => {
  for (const r of Object.values(BUILTIN_ROLES)) assert.ok(r.capabilities.length > 0, r.id);
});

test("each chief does their own part", () => {
  const cmo = staff("cmo1", [{ roleId: "cmo", divisions: [] }]);
  for (const c of [
    "requests:edit",
    "quotes:create",
    "orders:edit",
    "orders:handover",
    "hr:staff_edit",
    "users:manage_staff",
  ])
    assert.ok(can(coo, c, "prints"), c);
  for (const c of ["payments:refund_approve", "finance:expenses_approve", "payroll:approve", "finance:ledger_view"])
    assert.ok(!can(coo, c), `COO not: ${c}`);
  for (const c of ["quotes:pricing", "customers:edit", "content:publish"]) assert.ok(can(cmo, c), c);
  for (const c of ["payroll:view_all", "finance:ledger_view", "orders:edit"]) assert.ok(!can(cmo, c), `CMO not: ${c}`);
  for (const c of [
    "quotes:approve_executive",
    "invoices:view",
    "payments:refund",
    "payments:refund_approve",
    "finance:periods_close",
  ])
    assert.ok(can(cfo, c), c);
  assert.ok(!can(cfo, "requests:view"), "the CFO has no request queue");
});

test("the CEO oversees everything but moves no money alone", () => {
  for (const cap of ["requests:view", "orders:view", "payroll:view_all", "finance:ledger_view"])
    assert.ok(can(ceo, cap), cap);
  for (const cap of [
    "payroll:approve",
    "quotes:approve_executive",
    "finance:expenses_approve",
    "payments:refund_approve",
  ])
    assert.ok(can(ceo, cap), `approves: ${cap}`);
  for (const cap of [
    "payments:take",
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
  for (const d of ["apparel", "multimedia", "aid"]) {
    assert.ok(!can(opsPrints, "orders:view", d));
    assert.ok(!can(opsPrints, "reports:view_division", d));
  }
  assert.deepEqual(visibleDivisions(opsPrints, "orders:view"), ["prints"]);
  assert.ok(!can(opsPrints, "reports:view_group"));
});

test("the Finance Officer keeps the books but approves nothing", () => {
  const acc = staff("a1", [{ roleId: "accountant", divisions: [] }]);
  for (const cap of [
    "finance:journals_post",
    "payments:record",
    "payments:refund",
    "payroll:prepare",
    "finance:reports_view",
    "invoices:create",
  ])
    assert.ok(can(acc, cap, "prints"), cap);
  for (const cap of [
    "finance:expenses_approve",
    "payroll:approve",
    "payroll:disburse",
    "payments:refund_approve",
    "invoices:void",
    "finance:periods_close",
    "quotes:approve",
    "requests:view",
  ])
    assert.ok(!can(acc, cap), `not: ${cap}`);
  assert.ok(isMoneyRole(BUILTIN_ROLES.accountant)); // so only the CEO can give it
});
