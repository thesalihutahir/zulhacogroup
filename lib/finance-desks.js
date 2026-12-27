import { db, snap } from "@/lib/firebase-admin";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions } from "@/lib/content";
import { paystackOn } from "@/lib/paystack";
import { canRefund, seesRefund, canApproveRefund } from "@/lib/refunds";
import { openIssues } from "@/lib/money-issues";
import { fmtDate } from "@/lib/format";
import { lastMonths, monthLabel } from "@/lib/kpis";
import { currentMonth, monthBounds } from "@/lib/core/metrics.js";
import { spendStep, SPEND_STEP_TEXT } from "@/lib/core/approvals.js";

// Finance desks shared by the website pages and the app: Online payments, Ledger, Expenses and Budgets.

const ms = (v) => v?.toMillis?.() || v || 0;

/** Online payments: attempts, refunds, disputes, settlements and what can be refunded. */
export async function loadPaymentsDesk(me) {
  const vis = visibleDivisions(me, "payments:view"),
    inScope = (d) => !vis || vis.includes(d);
  const [at, rf, ds, st, pays, iss] = await Promise.all([
    db().collection("paymentAttempts").orderBy("createdMs", "desc").limit(150).get(),
    db().collection("refunds").orderBy("createdAt", "desc").limit(50).get(),
    db().collection("disputes").limit(50).get(),
    can(me, "finance:journals_post") ? db().collection("paystackSettlements").limit(60).get() : null,
    db().collection("payments").where("method", "==", "paystack").limit(100).get(),
    openIssues(),
  ]);
  const canPost = can(me, "finance:journals_post");
  const attempts = at.docs
    .map(snap)
    .filter((a) => inScope(a.division))
    .map((a) => ({
      reference: a.reference,
      number: a.number,
      kind: a.kind,
      method: a.method,
      amount: a.amountKobo / 100,
      fees: (a.feesKobo || 0) / 100,
      status: a.status,
      error: a.error || "",
      when: fmtDate(a.createdMs),
    }));
  const refunds = rf.docs
    .map(snap)
    .filter((r) => inScope(r.division))
    .map((r) => ({
      id: r.id,
      reference: r.reference,
      amount: r.amountKobo / 100,
      status: r.status,
      reason: r.reason,
      creditNote: r.creditNote || "",
      by: r.requestedBy,
      approvedBy: r.approvedBy || "",
      error: r.error || "",
      canApprove: r.status === "awaiting_approval" && canApproveRefund(me, r),
      canWithdraw: r.status === "awaiting_approval" && r.requestedByUid === me.uid,
      canCheck: ["sending", "unconfirmed", "pending"].includes(r.status) && seesRefund(me, r.division),
      when: fmtDate(ms(r.createdAt)),
    }));
  const disputes = ds.docs.map(snap).map((d) => ({
    id: d.id,
    reference: d.reference,
    status: d.status || d.event,
    amount: d.amount ? d.amount / 100 : null,
    dueAt: d.dueAt ? fmtDate(Date.parse(d.dueAt)) : "",
  }));
  const settlements = st
    ? st.docs
        .map(snap)
        .sort((a, b) => String(b.date).localeCompare(String(a.date)))
        .map((s) => ({
          id: s.id,
          amount: s.amountKobo / 100,
          fees: s.feesKobo / 100,
          gross: s.processedKobo / 100,
          status: s.status,
          confirmed: !!s.confirmed,
          date: s.date ? fmtDate(Date.parse(s.date)) : "",
        }))
    : null;
  const issues = iss
    .filter((i) => !i.division || inScope(i.division))
    .map((i) => ({
      id: i.id,
      title: i.title,
      detail: i.detail,
      when: fmtDate(i.createdMs),
      canRetry: canPost && !!i.journal,
      canClose: canPost,
    }));
  const refundable = canRefund(me)
    ? pays.docs
        .map(snap)
        .map((p) => ({ id: p.id, ref: p.ref, reference: p.reference, amount: p.amount, when: fmtDate(ms(p.at)) }))
    : [];
  return {
    paystackOn: paystackOn(),
    attempts,
    issues,
    refunds,
    disputes,
    settlements,
    refundable,
    canResolve: can(me, "payments:record"),
  };
}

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

/** Expense requests this person may see, who must approve each, and where they may submit. null when off. */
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
    .map((e) => ({
      id: e.id,
      description: e.description,
      category: e.category,
      vendor: e.vendor || "",
      division: e.division,
      divisionLabel: divisions.find((d) => d.slug === e.division)?.name || "Group",
      amount: e.amount,
      status: e.status,
      submittedBy: e.submittedBy,
      submittedByName: e.submittedByName,
      createdMs: e.createdMs,
      // Who must approve, by the spending limits (only once directors are set up).
      needs:
        e.status === "pending" && directors
          ? `${SPEND_STEP_TEXT[spendStep(e, settings.spendLimits)]}${
              (e.approvals || []).length ? ` Approved so far: ${e.approvals.map((a) => a.name).join(", ")}.` : ""
            }`
          : "",
    }));
  const sub = visibleDivisions(staff, "finance:expenses_submit");
  return {
    rows,
    divisions: [
      ...divisions.filter((d) => !sub || sub.includes(d.slug)).map((d) => ({ slug: d.slug, name: d.name })),
      ...(sub === null ? [{ slug: "group", name: "Group (head office)" }] : []),
    ],
    me: staff.uid,
    canApprove: approver,
    canPay: can(staff, "finance:expenses_approve") || can(staff, "payments:record"),
  };
}

/** Budgets by division for a month, against approved and paid expenses. null when off. */
export async function loadBudgets(staff, monthParam) {
  if (!moduleOn(await getSettings(), "expenses")) return null;
  const month = /^\d{4}-\d{2}$/.test(monthParam || "") ? monthParam : currentMonth(),
    [a, b] = monthBounds(month);
  const [bs, es] = await Promise.all([
    db().collection("budgets").where("month", "==", month).get(),
    db().collection("expenses").orderBy("createdAt", "desc").limit(1000).get(),
  ]);
  const budgets = Object.fromEntries(bs.docs.map(snap).map((x) => [x.division, x.lines || {}]));
  const spent = {};
  es.docs
    .map(snap)
    .filter((e) => ["approved", "paid"].includes(e.status) && e.createdMs >= a && e.createdMs < b)
    .forEach((e) => {
      (spent[e.division] ||= {})[e.category] = ((spent[e.division] || {})[e.category] || 0) + e.amount;
    });
  const cards = [
    ...divisions.map((d) => ({ slug: d.slug, name: d.name })),
    { slug: "group", name: "Group (head office)" },
  ].map((d) => ({ ...d, lines: budgets[d.slug] || {}, spent: spent[d.slug] || {} }));
  const months = [...new Set([month, ...lastMonths(6)])]
    .sort()
    .reverse()
    .map((m) => ({ value: m, label: monthLabel(m) }));
  return { cards, month, months, canManage: can(staff, "finance:budgets_manage") };
}
