import { db, snap } from "@/lib/firebase-admin";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions as DIVS } from "@/lib/content";
import { loadBalances } from "@/lib/ledger";
import { fromMinor, profitAndLoss, trialBalance, balanceSheet } from "@/lib/core/ledger.js";
import { currentMonth, monthBounds } from "@/lib/core/metrics.js";
import { financeOverview, periodFor, cashEffect } from "@/lib/core/finance-overview.js";
import { statementBlocks, budgetLine, monYear, wholeNaira } from "@/lib/core/finance-view.js";
import { lastMonths, monthLabel } from "@/lib/kpis";
import { fmtDate, naira } from "@/lib/format";
import { siteUrl } from "@/lib/api";

const PRESETS = ["month", "quarter", "half", "year"];
export const STATEMENTS = ["pl", "tb", "bs"];

/** Who may see what on the Finance page, and its tabs. null when the module is off. */
export async function financeAccess(me) {
  if (!moduleOn(await getSettings(), "finance")) return null;
  const canStatements = can(me, "finance:reports_view"),
    groupStatements = canStatements && visibleDivisions(me, "finance:reports_view") === null;
  const canOverview =
    canStatements ||
    visibleDivisions(me, "finance:ledger_view") === null ||
    (visibleDivisions(me, "finance:ledger_view") || []).length > 0;
  const tabs = [
    { id: "overview", label: "Overview" },
    ...(canStatements
      ? [
          { id: "pl", label: "Profit and loss" },
          { id: "tb", label: "Trial balance" },
        ]
      : []),
    ...(groupStatements ? [{ id: "bs", label: "Balance sheet" }] : []),
  ];
  return { canStatements, groupStatements, canOverview, tabs };
}

/** The view to show for a ?view= value. */
export function financeView(access, asked) {
  let view = STATEMENTS.includes(asked) && access.canStatements ? asked : "overview";
  if (view === "bs" && !access.groupStatements) view = "pl";
  return view;
}

/** The finance overview: figures, month by month, where money went, recent movements and budgets.
 *  q: { p: preset, d: division }. Returns { denied } when the person sees no division. */
export async function loadFinanceOverview(me, q = {}) {
  // Group-wide for the CEO/CFO; division finance staff see only their divisions.
  const wide =
    (can(me, "finance:reports_view") && visibleDivisions(me, "finance:reports_view") === null) ||
    visibleDivisions(me, "finance:ledger_view") === null;
  const vis = wide ? null : visibleDivisions(me, "finance:ledger_view") || [];
  if (!wide && !vis.length) return { denied: true };

  const preset = PRESETS.includes(q.p) ? q.p : "month";
  const options = wide
    ? [
        { value: "", label: "Whole group" },
        ...DIVS.map((d) => ({ value: d.slug, label: d.name })),
        { value: "group", label: "Head office" },
      ]
    : vis.map((s) => ({ value: s, label: DIVS.find((d) => d.slug === s)?.name || s }));
  const division = options.some((o) => o.value === q.d) ? q.d || null : wide ? null : vis[0];

  const month = currentMonth(),
    period = periodFor(preset, month),
    [a, b] = monthBounds(month);
  const [rows, js, bs, es] = await Promise.all([
    loadBalances(),
    db().collection("journals").orderBy("date", "desc").limit(120).get(),
    db().collection("budgets").where("month", "==", month).get(),
    db().collection("expenses").orderBy("createdAt", "desc").limit(1000).get(),
  ]);
  const o = financeOverview(rows, { period, division });
  const toN = (x) => ({ ...x, value: fromMinor(x.value) });
  const data = {
    kpis: Object.fromEntries(Object.entries(o.kpis).map(([k, v]) => [k, toN(v)])),
    trend: o.trend.map((t) => ({
      month: t.month,
      income: fromMinor(t.income),
      expenses: fromMinor(t.expenses),
      profit: fromMinor(t.profit),
    })),
    breakdown: o.breakdown.map((p) => ({ ...p, amount: fromMinor(p.amount) })),
    totalSpend: fromMinor(o.totalSpend),
  };

  // Recent journals that moved cash, within what this person may see.
  const name = (s) =>
    s === "group" ? "Head office" : DIVS.find((d) => d.slug === s)?.name.replace("Zulhaco ", "") || s;
  const txns = js.docs
    .map(snap)
    .filter((j) => !j.reversed)
    .map((j) => {
      const divs = [...new Set((j.lines || []).map((l) => l.division || "group"))];
      if (vis && !divs.some((d) => vis.includes(d))) return null;
      const amount = cashEffect(j, division || (vis && vis.length === 1 ? vis[0] : null));
      if (!amount || (division && !divs.includes(division))) return null;
      return {
        id: j.id,
        memo: j.memo,
        date: fmtDate(j.date),
        division: divs.length === 1 ? name(divs[0]) : "",
        amount: fromMinor(amount),
      };
    })
    .filter(Boolean)
    .slice(0, 8);

  // Budget against approved and paid expenses this month, by category.
  const inScope = (d) => (division ? d === division : !vis || vis.includes(d));
  const plan = {},
    spent = {};
  bs.docs
    .map(snap)
    .filter((x) => inScope(x.division))
    .forEach((x) =>
      Object.entries(x.lines || {}).forEach(([c, v]) => {
        plan[c] = (plan[c] || 0) + Number(v || 0);
      })
    );
  es.docs
    .map(snap)
    .filter(
      (e) => ["approved", "paid"].includes(e.status) && e.createdMs >= a && e.createdMs < b && inScope(e.division)
    )
    .forEach((e) => {
      spent[e.category] = (spent[e.category] || 0) + Number(e.amount || 0);
    });
  const budgets = Object.entries(plan)
    .filter(([, v]) => v > 0)
    .map(([category, budget]) => ({ category, budget, spent: spent[category] || 0 }))
    .sort((x, y) => y.spent / y.budget - x.spent / x.budget)
    .slice(0, 6);

  const periodLabel = preset === "month" ? monYear(month) : `${monYear(period.from)} to ${monYear(period.to)}`;
  return {
    data,
    preset,
    division,
    divisions: options,
    periodLabel,
    txns,
    budgets,
    budgetMonth: month,
    canManageBudgets: can(me, "finance:budgets_manage"),
  };
}

/** The overview as display-ready text for the app (the website formats the same figures in FinanceOverview). */
export function overviewForApp(v) {
  const k = v.data.kpis,
    hint = v.preset === "month" ? "vs last month" : "vs the period before";
  const kpi = (key, label, icon, goodWhenUp = true) => {
    const x = k[key],
      chg = x.change,
      dir = chg == null ? 0 : chg > 0 ? 1 : chg < 0 ? -1 : 0,
      good = dir === 0 ? null : dir > 0 === goodWhenUp;
    return {
      key,
      label,
      icon,
      value: wholeNaira(x.value),
      negative: x.value < 0,
      change: chg == null ? null : `${dir > 0 ? "+" : ""}${chg}%`,
      changeIcon: dir > 0 ? "trend-up" : dir < 0 ? "trend-down" : "minus",
      changeTone: good == null ? "" : good ? "success" : "danger",
      hint: chg == null ? "No earlier period to compare" : hint,
    };
  };
  const total = v.data.totalSpend;
  return {
    preset: v.preset,
    presets: [
      { value: "month", label: "This month" },
      { value: "quarter", label: "3 months" },
      { value: "half", label: "6 months" },
      { value: "year", label: "12 months" },
    ],
    division: v.division || "",
    divisions: v.divisions,
    periodLabel: v.periodLabel,
    kpis: [
      kpi("balance", "Total balance", "bank"),
      kpi("income", "Income", "arrow-in"),
      kpi("expenses", "Expenses", "arrow-out", false),
      kpi("profit", "Net profit", "coins"),
    ],
    months: [...v.data.trend].reverse().map((r) => ({
      month: monYear(r.month),
      income: wholeNaira(r.income),
      expenses: wholeNaira(r.expenses),
      profit: wholeNaira(r.profit),
      negative: r.profit < 0,
    })),
    spend: {
      total: total ? wholeNaira(total) : null,
      parts: total
        ? v.data.breakdown.map((p) => ({
            name: p.name,
            share: `${Math.round((p.amount / total) * 100)}%`,
            amount: wholeNaira(p.amount),
          }))
        : [],
    },
    txns: v.txns.map((t) => ({
      ...t,
      in: t.amount > 0,
      amountText: `${t.amount > 0 ? "+" : "−"}${wholeNaira(Math.abs(t.amount))}`,
      sub: `${t.date}${t.division ? ` · ${t.division}` : ""}`,
    })),
    budgets: v.budgets.map(budgetLine),
    budgetMonth: monYear(v.budgetMonth),
    canManageBudgets: v.canManageBudgets,
  };
}

/** Profit and loss, trial balance or balance sheet with its filters. q: { from, to, division }. */
export async function loadStatement(staff, q = {}, asked) {
  const vis = visibleDivisions(staff, "finance:reports_view"),
    canGroup = vis === null;
  const months = lastMonths(18).map((m) => ({ value: m, label: monthLabel(m) })),
    cur = currentMonth();
  const valid = (m) => (/^\d{4}-\d{2}$/.test(m || "") ? m : null);
  let from = valid(q.from) || cur.slice(0, 4) + "-01",
    to = valid(q.to) || cur;
  if (from > to) [from, to] = [to, from];
  let division = q.division || "";
  if (!canGroup && !vis.includes(division)) division = vis[0] || "";
  const view = asked === "bs" && !canGroup ? "pl" : asked;
  const rows = await loadBalances(),
    divs = DIVS.filter((d) => canGroup || vis.includes(d.slug));
  const opts = { from, to, division: division || null };
  const pl = view === "pl" ? profitAndLoss(rows, opts) : null,
    tb = view === "tb" ? trialBalance(rows, { upToMonth: to, division: division || null }) : null,
    bs = view === "bs" && canGroup ? balanceSheet(rows, { upToMonth: to }) : null;
  const byDivision =
    pl && canGroup && !division
      ? [...DIVS.map((d) => d.slug), "group"]
          .map((d) => {
            const x = profitAndLoss(rows, { from, to, division: d });
            return {
              slug: d,
              name: DIVS.find((y) => y.slug === d)?.name || "Head office (no division)",
              income: x.totalIncome,
              expenses: x.totalExpenses,
              profit: x.profit,
            };
          })
          .filter((x) => x.income || x.expenses)
      : null;
  const title = view === "pl" ? "Profit and loss" : view === "tb" ? "Trial balance" : "Balance sheet",
    scope = division ? DIVS.find((d) => d.slug === division)?.name : "Group, all divisions";
  const sheet = {
    division: division || "group",
    title,
    type: "statement",
    subtitle:
      view === "bs" || view === "tb"
        ? `As at the end of ${monthLabel(to)}`
        : `${monthLabel(from)} to ${monthLabel(to)}`,
    panel: [
      ["Scope", scope],
      ["Period", view === "pl" ? `${monthLabel(from)} to ${monthLabel(to)}` : `To ${monthLabel(to)}`],
      ["Prepared", `${new Date(Date.now() + 3600000).toISOString().slice(0, 10)}, live from the ledger`],
    ],
    to: { label: "For", lines: ["Directors", "Accountant"] },
    boxes: pl
      ? [
          ["Income", naira(pl.totalIncome / 100)],
          [pl.profit >= 0 ? "Profit" : "Loss", naira(Math.abs(pl.profit) / 100)],
        ]
      : tb
        ? [
            ["Total debits", naira(tb.debit / 100)],
            ["Total credits", naira(tb.credit / 100)],
          ]
        : bs
          ? [
              ["Total assets", naira(bs.totalAssets / 100)],
              ["Total equity", naira(bs.totalEquity / 100)],
            ]
          : [],
    side: { label: "Prepared by", lines: ["Finance, from the system", "Reviewed by: ____________"] },
    qr: {
      url: `${siteUrl()}/admin/finance?${new URLSearchParams({ view, from, to, ...(division ? { division } : {}) })}`,
      caption: "Scan to open the live report (staff sign-in)",
    },
    thanks: title,
    terms:
      "Prepared from postings in the system. Revenue is recognised when an invoice is issued, and expenses when they are marked paid. Your accountant should review it before it is used for statutory reporting.",
  };
  return {
    view,
    from,
    to,
    division,
    months,
    divisions: divs.map((d) => ({ slug: d.slug, name: d.name })),
    canGroup,
    sheet,
    pl,
    tb,
    bs,
    byDivision,
    blocks: statementBlocks({ pl, tb, bs, byDivision }),
  };
}
