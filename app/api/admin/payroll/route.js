import { z } from "zod";
import { notifyUser, notifyCapability } from "@/lib/notify";
import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { can } from "@/lib/rbac";
import { canApproveRun, runTotals } from "@/lib/core/payroll.js";
import {
  loadPayrollConfig,
  buildLine,
  postApproval,
  createPayslips,
  sendTransfers,
  checkTransfers,
  markPaidByHand,
  transfersReady,
} from "@/lib/payroll";
import { normalizeStaff, isSystemAccount } from "@/lib/core/roles.js";
import { protectedUid } from "@/lib/roles-store";
import { monthLabel } from "@/lib/kpis";
import { audit } from "@/lib/audit";

export const maxDuration = 60;
const adj = z
  .array(
    z.object({
      label: z.string().min(1).max(80),
      amount: z.number().positive().max(1e10),
      kind: z.enum(["earning", "deduction"]),
      type: z.enum(["advance", "other"]).optional(),
    })
  )
  .max(10);
const staffOf = async (uid) => {
  const d = await db().collection("staff").doc(uid).get();
  return d.exists ? normalizeStaff(uid, d.data(), protectedUid()) : null;
};
const loadRun = async (id) => {
  const d = await db()
    .collection("payrollRuns")
    .doc(String(id || ""))
    .get();
  return d.exists ? snap(d) : null;
};

export async function POST(req) {
  const b = await readJson(req);
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const me = g.staff,
    who = me.name || me.email,
    cfgP = loadPayrollConfig();
  const need = (cap) => (can(me, cap) ? null : bad("You do not have permission for this payroll action.", 403));

  if (b?.action === "run.create") {
    const e = need("payroll:prepare");
    if (e) return e;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(b.month || "")) return bad("Choose a month.");
    const config = await cfgP,
      profs = (await db().collection("payrollProfiles").limit(500).get()).docs
        .map(snap)
        .filter((p) => p.active !== false && p.basic > 0);
    if (!profs.length) return bad("No staff have payroll profiles yet. Add them under Profiles first.");
    const n = (await db().collection("payrollRuns").where("month", "==", b.month).get()).size + 1,
      id = `${b.month}-${n}`;
    const lines = [];
    for (const p of profs) {
      const st = await staffOf(p.uid);
      if (st && st.active && !isSystemAccount(st)) lines.push(buildLine(p, st, config));
    }
    if (!lines.length) return bad("No active staff with payroll profiles were found.");
    await db()
      .collection("payrollRuns")
      .doc(id)
      .set({
        month: b.month,
        label: `${monthLabel(b.month)}${n > 1 ? ` (run ${n})` : ""}`,
        status: "draft",
        lines,
        totals: runTotals(lines),
        createdBy: who,
        createdByUid: me.uid,
        approvals: [],
        createdAt: FieldValue.serverTimestamp(),
      });
    await audit(me, "payroll.create", { id }, { staff: lines.length });
    return json({ ok: true, id });
  }
  const run = await loadRun(b?.id);
  if (!run) return bad("Pay run not found.", 404);
  const lock = (st) =>
    st.includes(run.status) ? null : bad(`This run is ${run.status} and cannot be changed that way.`);

  if (b.action === "run.adjust") {
    const e = need("payroll:prepare") || lock(["draft"]);
    if (e) return e;
    const a = adj.safeParse(b.adjustments);
    if (!a.success) return bad("Check the adjustments.");
    const config = await cfgP,
      pd = await db().collection("payrollProfiles").doc(String(b.uid)).get(),
      st = await staffOf(String(b.uid));
    if (!pd.exists || !st) return bad("Staff member not found.");
    const lines = run.lines.map((l) => (l.uid === b.uid ? buildLine(snap(pd), st, config, a.data) : l));
    await db()
      .collection("payrollRuns")
      .doc(run.id)
      .update({ lines, totals: runTotals(lines) });
    await audit(me, "payroll.adjust", { id: run.id }, { uid: b.uid });
    return json({ ok: true });
  }
  if (b.action === "run.remove") {
    const e = need("payroll:prepare") || lock(["draft"]);
    if (e) return e;
    const lines = run.lines.filter((l) => l.uid !== b.uid);
    if (!lines.length) return bad("A run needs at least one person.");
    await db()
      .collection("payrollRuns")
      .doc(run.id)
      .update({ lines, totals: runTotals(lines) });
    return json({ ok: true });
  }
  if (b.action === "run.submit") {
    const e = need("payroll:prepare") || lock(["draft"]);
    if (e) return e;
    if (run.lines.some((l) => l.calc.net < 0))
      return bad("A pay line has a negative net amount. Fix it before submitting.");
    await db().collection("payrollRuns").doc(run.id).update({
      status: "pending_approval",
      approvals: [],
      submittedBy: who,
      submittedAt: FieldValue.serverTimestamp(),
      createdByUid: me.uid,
    });
    await notifyCapability(
      "payroll:approve",
      null,
      {
        title: `Pay run to approve: ${run.label}`,
        body: `${run.lines.length} staff`,
        href: `/admin/payroll/${run.id}`,
        type: "approval",
      },
      { excludeUid: me.uid }
    );
    await audit(me, "payroll.submit", { id: run.id }, run.totals);
    return json({ ok: true });
  }
  if (b.action === "run.approve") {
    const e = need("payroll:approve");
    if (e) return e;
    const config = await cfgP,
      chk = canApproveRun(run, me.uid, Number(config.approvalsRequired) || 2);
    if (!chk.ok) return bad(chk.reason, 403);
    const approval = { uid: me.uid, name: who, at: Date.now() };
    if (!chk.completes) {
      await db()
        .collection("payrollRuns")
        .doc(run.id)
        .update({ approvals: FieldValue.arrayUnion(approval) });
      await audit(me, "payroll.approve_partial", { id: run.id });
      return json({ ok: true, message: "Your approval is recorded. Another approver is needed." });
    }
    try {
      await postApproval(run, who);
    } catch (x) {
      return bad(x.message);
    }
    await createPayslips(run);
    await db()
      .collection("payrollRuns")
      .doc(run.id)
      .update({
        status: "approved",
        approvals: FieldValue.arrayUnion(approval),
        approvedAt: FieldValue.serverTimestamp(),
      });
    await Promise.all(
      run.lines.map((l) =>
        notifyUser(l.uid, { title: `Your payslip for ${run.label} is ready`, href: "/admin/me/pay", type: "money" })
      )
    );
    await audit(me, "payroll.approve", { id: run.id }, run.totals);
    return json({ ok: true, message: "Approved. Payslips are now available to staff." });
  }
  if (b.action === "run.cancel") {
    const e = need("payroll:prepare") || lock(["draft", "pending_approval"]);
    if (e) return e;
    await db().collection("payrollRuns").doc(run.id).update({ status: "cancelled" });
    await audit(me, "payroll.cancel", { id: run.id });
    return json({ ok: true });
  }
  if (b.action === "run.disburse") {
    const e = need("payroll:disburse") || lock(["approved", "paying"]);
    if (e) return e;
    try {
      if (b.method === "paystack") {
        if (!transfersReady())
          return bad("Sending money is off until the separate Paystack transfer key is added. Use the bank file.");
        const r = await sendTransfers(run, who);
        await audit(me, "payroll.disburse", { id: run.id }, { method: "paystack", lines: r.queued });
        const msg = [
          r.queued ? `${r.queued} payment(s) handed to Paystack. Each shows Paid only when the bank confirms.` : "",
          r.refused.length ? `Paystack refused ${r.refused.length}: ${r.reason}` : "",
          r.unclear.length
            ? `No answer yet for ${r.unclear.join(", ")}. Check with Paystack in a few minutes before doing anything else.`
            : "",
        ].filter(Boolean);
        return r.queued ? json({ ok: true, message: msg.join(" ") }) : bad(msg.join(" "), 502);
      }
      const open = run.lines.filter((x) => ["pending", "failed"].includes(x.payStatus) && x.calc.net > 0),
        held = run.lines.filter((x) => ["sending", "queued"].includes(x.payStatus)).length;
      if (!open.length) return bad("Every payment left is with Paystack. Check with Paystack first.");
      for (const l of open) await markPaidByHand(run.id, l.uid, b.reference, who);
      await audit(me, "payroll.disburse", { id: run.id }, { method: "manual" });
      return json({
        ok: true,
        message: held ? `Marked as paid. ${held} still with Paystack were left alone.` : "Marked as paid.",
      });
    } catch (x) {
      return bad(x.message);
    }
  }
  if (b.action === "run.check") {
    const e = need("payroll:disburse") || lock(["approved", "paying"]);
    if (e) return e;
    if (!transfersReady()) return bad("The Paystack transfer key has not been added.", 503);
    const r = await checkTransfers(run.id, who),
      n = (st) => r.run.lines.filter((l) => l.payStatus === st).length;
    return json({
      ok: true,
      message: `Paid: ${n("paid")}. With Paystack: ${n("queued") + n("sending")}. Failed: ${n("failed")}.${r.unclear.length ? ` No answer for ${r.unclear.join(", ")}.` : ""}`,
    });
  }
  if (b.action === "run.markPaid") {
    const e = need("payroll:disburse") || lock(["approved", "paying"]);
    if (e) return e;
    try {
      await markPaidByHand(run.id, String(b.uid), b.reference, who);
    } catch (x) {
      return bad(x.message);
    }
    await audit(me, "payroll.markPaid", { id: run.id }, { uid: b.uid });
    return json({ ok: true });
  }
  return bad("Unknown action");
}
