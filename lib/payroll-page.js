import "server-only";
import { db, snap } from "@/lib/firebase-admin";
import { can } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions } from "@/lib/content";
import { listStaff } from "@/lib/queries";
import { loadPayrollConfig, paystackBalance, paystackReady, payrollNeed, transfersReady } from "@/lib/payroll";
import { canApproveRun, payRow, payTitle } from "@/lib/core/payroll.js";
import { getSecurity } from "@/lib/mfa";
import { approvalWorld } from "@/lib/transfers";
import { naira } from "@/lib/format";

const PAYROLL_CAPS = ["payroll:view_all", "payroll:prepare", "payroll:approve", "payroll:disburse"];
const allowed = (staff) => PAYROLL_CAPS.some((c) => can(staff, c));

/**
 * Payroll home: pay runs, staff pay profiles (only for people who prepare payroll) and the payroll rules.
 * Returns { denied } without any payroll capability, { off } when Payroll is switched off.
 */
export async function loadPayroll(staff) {
  if (!moduleOn(await getSettings(), "payroll")) return { off: true };
  if (!allowed(staff)) return { denied: true };
  const canPrepare = can(staff, "payroll:prepare"),
    canApprove = can(staff, "payroll:approve");
  const [rs, st, ps, config] = await Promise.all([
    db().collection("payrollRuns").orderBy("createdAt", "desc").limit(60).get(),
    canPrepare ? listStaff() : Promise.resolve([]),
    canPrepare ? db().collection("payrollProfiles").limit(500).get() : Promise.resolve({ docs: [] }),
    loadPayrollConfig(),
  ]);
  const runs = rs.docs.map(snap).map((r) => ({
    id: r.id,
    label: r.label,
    title: payTitle(r),
    status: r.status,
    count: r.lines.length,
    gross: r.totals.gross,
    net: r.totals.net,
  }));
  const prof = Object.fromEntries(
    ps.docs.map(snap).map((p) => [
      p.id,
      {
        basic: p.basic,
        allowances: p.allowances || [],
        active: p.active !== false,
        costDivision: p.costDivision || "",
        bank: p.bank || null,
      },
    ])
  );
  const people = st
    .filter((u) => u.active !== false)
    .map((u) => ({ uid: u.uid, name: u.name || u.email, email: u.email, profile: prof[u.uid] || null }));
  return {
    runs,
    staff: people,
    config: {
      deductions: config.deductions || [],
      taxBands: config.taxBands || [],
      taxLabel: config.taxLabel,
      approvalsRequired: config.approvalsRequired || 1,
    },
    canPrepare,
    canApprove,
    divisions: divisions.map((d) => ({ slug: d.slug, name: d.name })),
    paystack: paystackReady(),
  };
}

/**
 * One pay run. Bank details in full only for people who prepare or pay; others see the bank and number.
 * Returns { denied }, { off } or { missing } when there is no such run.
 */
export async function loadPayRun(staff, id) {
  if (!moduleOn(await getSettings(), "payroll")) return { off: true };
  if (!allowed(staff)) return { denied: true };
  const d = await db().collection("payrollRuns").doc(String(id)).get();
  if (!d.exists) return { missing: true };
  const run = snap(d),
    config = await loadPayrollConfig(),
    canPrepare = can(staff, "payroll:prepare"),
    required = Number(config.approvalsRequired) || 1,
    owed = run.lines.filter((l) => l.calc.net > 0),
    left = owed.filter((l) => l.payStatus !== "paid"),
    need = payrollNeed(run.lines),
    waits = run.status === "pending_approval",
    live = ["draft", "pending_approval", "approved", "paying"].includes(run.status) && need > 0;
  const [balance, sec, world] = await Promise.all([
    live && paystackReady() ? paystackBalance().catch(() => null) : null,
    getSecurity(staff.uid),
    waits ? approvalWorld() : null,
  ]);
  const people = (n) => `${n} ${n === 1 ? "person" : "people"}`,
    short = balance === null ? 0 : Math.max(0, need - balance);
  return {
    title: payTitle(run),
    hero: {
      label: !left.length
        ? `Paid to ${people(owed.length)}`
        : left.length < owed.length
          ? `Still to pay ${left.length} of ${people(owed.length)}`
          : `To pay ${people(owed.length)}`,
      amount: (left.length ? left : owed).reduce((s, l) => s + l.calc.net, 0) / 100,
      note:
        balance === null
          ? ""
          : `${naira(balance / 100)} in Paystack. ${short ? `Add ${naira(short / 100)} first.` : "Enough for everyone."}`,
      short: short / 100,
    },
    rows: run.lines.map(payRow),
    approvers: waits
      ? world.people
          .filter((p) => can(p, "payroll:approve") && canApproveRun(run, p.uid, required).ok)
          .map((p) => p.name || p.email)
      : [],
    needsSecondStep: !sec?.enabled,
    returnNote: run.returnNote || null,
    run: {
      id: run.id,
      label: run.label,
      status: run.status,
      totals: run.totals,
      createdBy: run.createdBy,
      createdByUid: run.createdByUid,
      approvals: (run.approvals || []).map((a) => ({ uid: a.uid, name: a.name })),
      lines: run.lines.map((l) => ({
        uid: l.uid,
        name: l.name,
        division: l.division,
        basic: l.basic,
        allowances: l.allowances,
        adjustments: l.adjustments,
        calc: l.calc,
        bank:
          canPrepare || can(staff, "payroll:disburse")
            ? l.bank
            : l.bank
              ? { bankName: l.bank.bankName, accountNumber: l.bank.accountNumber }
              : null,
        payStatus: l.payStatus,
        paidVia: l.paidVia || null,
        error: l.error || null,
      })),
    },
    canPrepare,
    canApprove: can(staff, "payroll:approve"),
    canDisburse: can(staff, "payroll:disburse"),
    required,
    paystack: transfersReady(),
    meUid: staff.uid,
  };
}
