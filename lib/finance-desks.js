import { db, snap } from "@/lib/firebase-admin";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions } from "@/lib/content";
import { lastMonths, monthLabel } from "@/lib/kpis";
import {
  spendStep,
  evaluateSpend,
  ownLimit,
  BOTH_DIRECTORS_CATEGORIES,
  SPEND_STEP_TEXT,
} from "@/lib/core/approvals.js";
import { spendLabel, paidFromLabel, PAID_FROM } from "@/lib/core/spend.js";
import { EXPENSE_CATEGORIES } from "@/lib/constants";
import { fmtWhen } from "@/lib/format";

const STATE = {
  pending: ["Waiting", "warning"],
  approved: ["To pay", "info"],
  paid: ["Paid", "success"],
  rejected: ["Refused", "danger"],
};

// Finance desks shared by the website pages and the app: Ledger, Expenses and Budgets.

/** The ledger: recent journals this person may see, with what they may do. null when Finance is off. */
export async function loadLedger(staff) {
  const settings = await getSettings();
  if (!moduleOn(settings, "finance")) return null;
  const vis = visibleDivisions(staff, "finance:ledger_view");
  const journals = (await db().collection("journals").orderBy("createdAt", "desc").limit(200).get()).docs
    .map(snap)
    .filter((j) => !vis || j.lines.some((l) => !l.division || vis.includes(l.division)))
    .map((j) => ({
      id: j.id,
      date: j.date,
      memo: j.memo,
      source: j.source || null,
      total: j.total,
      by: j.by || "",
      reversed: !!j.reversed,
      lines: j.lines,
    }));
  return {
    journals,
    divisions: divisions.map((d) => ({ slug: d.slug, name: d.name })),
    canPost: can(staff, "finance:journals_post"),
    canClose: can(staff, "finance:periods_close"),
    lockedThrough: settings.ledgerLockedThrough || "",
    months: lastMonths(18).map((m) => ({ value: m, label: monthLabel(m) })),
  };
}

/** The expenses this person may see and what they may do with each. null when switched off. */
export async function loadExpenses(staff) {
  const settings = await getSettings();
  if (!moduleOn(settings, "expenses")) return null;
  const directors = (await db().collection("staff").where("director", "==", true).get()).docs.filter(
    (d) => d.data().active !== false
  ).length;
  const approver = can(staff, "finance:expenses_approve") || staff.director === true,
    all = (await db().collection("expenses").orderBy("createdAt", "desc").limit(300).get()).docs.map(snap);
  const vis = visibleDivisions(staff, "finance:ledger_view");
  const rows = all
    .filter(
      (e) =>
        approver ||
        e.submittedBy === staff.uid ||
        (vis && vis.includes(e.division)) ||
        (vis === null && can(staff, "finance:ledger_view"))
    )
    .map((e) => {
      const mine = e.submittedBy === staff.uid,
        verdict =
          e.status === "pending" &&
          evaluateSpend({
            expense: e,
            actor: staff,
            activeDirectors: directors,
            limits: settings.spendLimits,
            canApprove: can(staff, "finance:expenses_approve", e.division),
          }).ok;
      const [status, tone] = STATE[e.status] || STATE.pending,
        from = e.paymentMethod || e.paidFrom;
      return {
        id: e.id,
        title: e.description,
        sub: `${spendLabel(e.category)}, ${fmtWhen(e.createdMs).split(",")[0]}`,
        amount: e.amount,
        icon: "receipt",
        state: e.status,
        status: verdict ? "Approve it" : status,
        tone,
        mine,
        bill: e.bill || null,
        lines: [
          ["Recorded as", spendLabel(e.category)],
          [e.status === "paid" || e.paidFrom ? "Paid from" : "Paid", from ? paidFromLabel(from) : "Not yet"],
          ["Added by", `${e.submittedByName}, ${fmtWhen(e.createdMs)}`],
          ...(e.vendor ? [["Paid to", e.vendor]] : []),
          ...((e.approvals || []).length ? [["Approved by", e.approvals.map((a) => a.name).join(" and ")]] : []),
          ...(e.status === "rejected" ? [["Refused by", e.decidedBy || ""]] : []),
          ...(e.decisionNote ? [["Reason", e.decisionNote]] : []),
        ],
        needs: e.status === "pending" && directors ? SPEND_STEP_TEXT[spendStep(e, settings.spendLimits)] : "",
        canApprove: verdict,
        canPay:
          e.status === "approved" &&
          (can(staff, "finance:expenses_approve", e.division) || can(staff, "payments:record", e.division)),
        canWithdraw: mine && e.status === "pending",
      };
    });
  return { rows };
}

/** What "Add an expense" needs: the kinds of spending and how much this person may record without asking. */
export async function loadAddExpense(staff) {
  const settings = await getSettings();
  if (!moduleOn(settings, "expenses") || !can(staff, "finance:expenses_submit")) return null;
  const directors = (await db().collection("staff").where("director", "==", true).get()).docs.filter(
    (d) => d.data().active !== false
  ).length;
  return {
    kinds: EXPENSE_CATEGORIES.map((c) => ({ value: c, label: spendLabel(c) })),
    paidFrom: PAID_FROM,
    limit: ownLimit(staff, { activeDirectors: directors, limits: settings.spendLimits }),
    always: BOTH_DIRECTORS_CATEGORIES,
  };
}
