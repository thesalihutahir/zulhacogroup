import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions as DIVS } from "@/lib/content";
import { loadBalances } from "@/lib/ledger";
import { profitAndLoss, trialBalance, balanceSheet } from "@/lib/core/ledger.js";
import { currentMonth } from "@/lib/core/metrics.js";
import { statementBlocks } from "@/lib/core/finance-view.js";
import { lastMonths, monthLabel } from "@/lib/kpis";
import { naira } from "@/lib/format";
import { siteUrl } from "@/lib/api";
import { docDate } from "@/lib/doc-parts";
import { monthRange, shiftMonth } from "@/lib/core/finance-overview.js";

export const STATEMENTS = ["pl", "tb", "bs"];

/** Who may open the statements. null when the module is off. */
export async function financeAccess(me) {
  if (!moduleOn(await getSettings(), "finance")) return null;
  const canStatements = can(me, "finance:reports_view");
  return { canStatements, groupStatements: canStatements && visibleDivisions(me, "finance:reports_view") === null };
}
/** The statement for a ?view= value, or "" for the income and expenses page. */
export function financeView(access, asked) {
  if (!STATEMENTS.includes(asked) || !access.canStatements) return "";
  return asked === "bs" && !access.groupStatements ? "pl" : asked;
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
  // For the printed paper: the same length of time just before, and whether the month is closed.
  const span = monthRange(from, to).length,
    before = [shiftMonth(from, -span), shiftMonth(from, -1)],
    nameOf = (a, b) => (a === b ? monthLabel(a) : `${monthLabel(a)} to ${monthLabel(b)}`),
    short = (a, b) => (a === b ? monthLabel(a) : "Before");
  return {
    prev: pl && {
      pl: profitAndLoss(rows, { from: before[0], to: before[1], division: opts.division }),
      label: short(...before),
    },
    short: from === to ? monthLabel(from) : "This period",
    periodLabel: nameOf(from, to),
    toLabel: monthLabel(to),
    scope: division ? scope : "All divisions",
    preparedOn: docDate(new Date(Date.now() + 3600000).toISOString().slice(0, 10)),
    closed: to <= ((await getSettings()).ledgerLockedThrough || ""),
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
