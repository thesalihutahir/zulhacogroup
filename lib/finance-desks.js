import { db, snap } from "@/lib/firebase-admin";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions } from "@/lib/content";
import { lastMonths, monthLabel } from "@/lib/kpis";
import { currentMonth, monthBounds } from "@/lib/core/metrics.js";
import { spendStep, SPEND_STEP_TEXT } from "@/lib/core/approvals.js";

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
