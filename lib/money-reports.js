import "server-only";
import { db } from "@/lib/firebase-admin";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { loadBalances } from "@/lib/ledger";
import { lastMonths, monthLabel } from "@/lib/kpis";
import { currentMonth } from "@/lib/core/metrics.js";
import { monthToClose, closeProblem, closedMonths, monthName } from "@/lib/core/month-end.js";
import { preparedBooks } from "@/lib/books";
import { unmatchedIn } from "@/lib/bank";
import { monthEnd } from "@/lib/core/books.js";

/** The last closed month (read fresh, never from a cache) and the first month with anything in the books. */
export async function periodState() {
  const [s, rows] = await Promise.all([db().collection("settings").doc("main").get(), loadBalances()]);
  return {
    lockedThrough: (s.exists && s.data().ledgerLockedThrough) || "",
    firstMonth: rows.reduce((m, r) => (!m || r.month < m ? r.month : m), ""),
  };
}

const REPORTS = [
  { book: "profit", view: "pl", icon: "trend-up", title: "Profit and loss", sub: "What we earned and spent" },
  { book: "balance", view: "bs", icon: "box", title: "Balance sheet", sub: "What we own and owe", group: true },
  { book: "cash", icon: "bank", title: "Cash and bank movements", sub: "Every account, line by line" },
  { book: "payroll", icon: "users", title: "Payroll summary", sub: "Pay, tax and pension", group: true },
  { book: "general", icon: "book", title: "Full ledger", sub: "For the accountant" },
];
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const shortDate = (ms) =>
  new Date(ms + 3600000).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** Reports and month end, for the website and the app. q: { p: "" | "year" | "pick", from, to }. null: not for them. */
export async function loadReports(staff, q = {}) {
  if (!can(staff, "finance:reports_view") || !moduleOn(await getSettings(), "finance")) return null;
  const vis = visibleDivisions(staff, "finance:reports_view"),
    scope = vis === null ? "group" : vis[0],
    now = currentMonth(),
    p = ["year", "pick"].includes(q.p) ? q.p : "";
  let from = now,
    to = now;
  if (p === "year") from = `${now.slice(0, 4)}-01`;
  if (p === "pick") {
    to = MONTH.test(q.to || "") && q.to <= now ? q.to : now;
    from = MONTH.test(q.from || "") && q.from <= to ? q.from : to;
  }
  const { lockedThrough, firstMonth } = await periodState(),
    month = monthToClose({ lockedThrough, firstMonth, now }),
    closed = closedMonths({ lockedThrough, firstMonth });
  const [unmatched, copies] = await Promise.all([
    month ? unmatchedIn(month) : 0,
    Promise.all(closed.map((m) => preparedBooks(m, scope).catch(() => null))),
  ]);
  const problem = month && closeProblem({ month, lockedThrough, firstMonth, now, unmatched });
  return {
    period: p,
    from,
    to,
    periods: [
      { id: "", label: monthLabel(now) },
      { id: "year", label: "Year so far" },
      { id: "pick", label: "Pick dates" },
    ],
    months: lastMonths(24).map((m) => ({ value: m, label: monthLabel(m) })),
    reports: REPORTS.filter((r) => !r.group || scope === "group").map(({ book, view, icon, title, sub }) => ({
      id: book,
      icon,
      title,
      sub,
      file: `/api/admin/books?${new URLSearchParams({ from, month: to, scope, book })}`,
      // The books are kept by month, so the other reports are papers only for one month.
      paper: view
        ? `/api/papers/statement/${view}?${new URLSearchParams({ from, to, ...(scope === "group" ? {} : { division: scope }) })}`
        : from === to
          ? `/api/papers/books/${to}?${new URLSearchParams({ scope, book })}`
          : null,
      view: view
        ? `/admin/finance?${new URLSearchParams({ view, from, to, ...(scope === "group" ? {} : { division: scope }) })}`
        : null,
    })),
    close: month && {
      month,
      title: `Close ${monthName(month)}`,
      sub: unmatched
        ? `${unmatched} bank ${unmatched === 1 ? "payment" : "payments"} left to match`
        : problem
          ? `From ${shortDate(Date.parse(`${monthEnd(month)}T12:00:00Z`) + 86400000)}`
          : "The bank is matched, ready to close",
      ready: !problem,
      problem,
      match: unmatched && can(staff, "finance:reconcile") ? `/admin/finance/match?month=${month}` : null,
      canClose: can(staff, "finance:periods_close"),
    },
    closed: closed.map((m, i) => ({
      month: m,
      title: monthName(m),
      sub: copies[i]?.preparedMs ? `Closed ${shortDate(copies[i].preparedMs)}` : "Closed",
      href: `/admin/finance/books/month?${new URLSearchParams({ month: m, scope })}`,
    })),
  };
}
