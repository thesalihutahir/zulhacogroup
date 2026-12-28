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
  paystackReady,
  paystackBalance,
  payrollNeed,
} from "@/lib/payroll";
import { nameCheck, secondStep } from "@/lib/transfers";
import { sendingOff } from "@/lib/paystack";
import { naira } from "@/lib/format";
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

  /** Hand every unpaid salary to Paystack, or say what is missing first. Only for an approved run. */
  async function payNow(r, done = "") {
    const say = (m) => [done, m].filter(Boolean).join(" ");
    const stop = (m) => (done ? json({ ok: true, message: say(m) }) : bad(m));
    if (!transfersReady()) return stop("Sending money is not set up yet, so pay with the bank file.");
    const short = payrollNeed(r.lines) - (await paystackBalance().catch(() => NaN));
    if (Number.isNaN(short)) return stop("Paystack did not answer, so nobody was paid. Tap Pay now in a minute.");
    if (short > 0) return stop(`Add ${naira(short / 100)} to Paystack first, then tap Pay now.`);
    let out;
    try {
      out = await sendTransfers(r, who);
    } catch (x) {
      return stop(x.message);
    }
    await audit(me, "payroll.disburse", { id: r.id }, { method: "paystack", lines: out.queued });
    const msg = [
      out.queued ? "Sent to Paystack. Each person shows Paid when the bank confirms." : "",
      out.refused.length ? `Paystack refused ${out.refused.join(", ")}: ${out.reason}` : "",
      out.unclear.length
        ? `No answer yet for ${out.unclear.join(", ")}. We keep checking; do not pay them another way.`
        : "",
    ]
      .filter(Boolean)
      .join(" ");
    return out.queued || done ? json({ ok: true, message: say(msg) }) : bad(msg, 502);
  }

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
      return bad("Someone’s deductions are more than their pay. Fix it first.");
    // Every account is confirmed with the bank before anyone is asked to approve.
    let lines = run.lines;
    if (paystackReady())
      try {
        lines = [];
        for (const l of run.lines)
          lines.push(
            l.bank?.accountNumber && !l.bank.confirmed
              ? {
                  ...l,
                  bank: {
                    ...l.bank,
                    confirmed: true,
                    accountName: await nameCheck(l.bank).catch((x) => {
                      throw new Error(`${l.name}: ${x.message}`);
                    }),
                  },
                }
              : l
          );
      } catch (x) {
        return bad(x.message);
      }
    await db().collection("payrollRuns").doc(run.id).update({
      lines,
      returnNote: null,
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
      chk = canApproveRun(run, me.uid, Number(config.approvalsRequired) || 1);
    if (!chk.ok) return bad(chk.reason, 403);
    try {
      await secondStep(me, b.code);
    } catch (x) {
      return json({ error: x.message, code: x.code || null }, 400);
    }
    const approval = { uid: me.uid, name: who, at: Date.now() };
    // Decided on the run as it is now: when two people approve at the same moment, the later one completes it.
    let last = chk.completes;
    if (!last) {
      const ref = db().collection("payrollRuns").doc(run.id);
      const no = await db().runTransaction(async (tx) => {
        const fresh = snap(await tx.get(ref)),
          c = canApproveRun(fresh, me.uid, Number(config.approvalsRequired) || 1);
        if (!c.ok) return c.reason;
        last = c.completes;
        if (!last) tx.update(ref, { approvals: [...(fresh.approvals || []), approval] });
        return null;
      });
      if (no) return bad(no, 409);
    }
    if (!last) {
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
    return payNow({ ...run, status: "approved" }, "Approved.");
  }
  if (b.action === "run.return") {
    const e = lock(["pending_approval"]);
    if (e) return e;
    const mine = run.createdByUid === me.uid;
    if (!mine && !can(me, "payroll:approve")) return bad("You do not have permission for this payroll action.", 403);
    const note = String(b.note || "")
      .trim()
      .slice(0, 300);
    if (!mine && note.length < 3) return bad("Say what should be changed.");
    await db()
      .collection("payrollRuns")
      .doc(run.id)
      .update({ status: "draft", approvals: [], returnNote: mine ? null : `${who}: ${note}` });
    if (!mine)
      await notifyUser(run.createdByUid, {
        title: `${run.label} pay was sent back`,
        body: note,
        href: `/admin/payroll/${run.id}`,
        type: "money",
      });
    await audit(me, "payroll.return", { id: run.id });
    return json({ ok: true, message: mine ? "You can change it again." : `Sent back to ${run.createdBy}.` });
  }
  if (b.action === "run.cancel") {
    const e = need("payroll:prepare") || lock(["draft", "pending_approval"]);
    if (e) return e;
    await db().collection("payrollRuns").doc(run.id).update({ status: "cancelled" });
    await audit(me, "payroll.cancel", { id: run.id });
    return json({ ok: true });
  }
  if (b.action === "run.disburse") {
    // An approved run may be released by either side of it; marking pay as made by hand is Finance's.
    const e =
      (b.method === "paystack" && can(me, "payroll:approve") ? null : need("payroll:disburse")) ||
      lock(["approved", "paying"]);
    if (e) return e;
    try {
      if (b.method === "paystack") {
        try {
          await secondStep(me, b.code);
        } catch (x) {
          return json({ error: x.message, code: x.code || null }, 400);
        }
        return payNow(run);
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
    if (!transfersReady()) return bad(sendingOff(), 503);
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
