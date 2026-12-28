// What each Home dashboard shows, as plain data: the website renders it with its widgets
// (components/dashboards/dashboards.jsx) and the Android app renders the same blocks natively
// (/api/app/home), so both always show the same figures, lists and wording.
//
// Shapes:
//   figure: { label, value, format?: "number"|"naira", icon, tone?: ""|"warning"|"danger", hint?, href? }
//   panel:  { title, action?: { label, href }, badge?: { tone, label }, span?, body }
//   body:   { kind: "list", rows: [{ label, value }], format?, empty }
//         | { kind: "bars", total, recent, before }
//         | { kind: "rows", rows: [row], empty, big? }
//         | { kind: "activity", rows: [activityRow] }
//   row:    { ref?, href?, text?, label?, right?: { badge?: { tone, label }, text?, tone?, value?, sub? } }
import { REQUEST_STATUS, ORDER_STATUS, ORDER_FLOW } from "../constants.js";
import { statusTone } from "../status.js";
import { businessMinutesBetween } from "../hours.js";
import { daysUntil } from "./reminders.js";
import { activityRow } from "./activity-text.js";
import { naira, fmtDate } from "../format.js";
import {
  byDay,
  countBy,
  sum,
  topN,
  funnel,
  receivables,
  overdueOrders,
  revenueByDivision,
  slaStats,
  isActiveOrder,
  todayISO,
  DAY,
} from "./metrics.js";

const open = (r) => !["converted", "lost", "closed"].includes(r.status);
const pendingQuotes = (quotes) => quotes.filter((q) => q.status === "pending_approval");
const fmtNaira = naira;

const reqRow = (r) => ({ ref: r.ref, href: `/admin/jobs/${r.id}` });
const orderLink = (o) => ({ ref: o.ref, href: `/admin/jobs/${o.requestId || o.id}` });

function bars(items, getMs) {
  const data = byDay(items, getMs);
  const total = data.reduce((s, d) => s + d.n, 0);
  const half = Math.floor(data.length / 2);
  const recent = data.slice(half).reduce((s, d) => s + d.n, 0);
  return { kind: "bars", total, recent, before: total - recent };
}
const approvals = (quotes, limit, DIV) => ({
  title: "Price cuts awaiting a director",
  body: {
    kind: "rows",
    empty: "Nothing waiting.",
    rows: pendingQuotes(quotes)
      .slice(0, 8)
      .map((q) => ({
        ref: q.ref,
        href: "/admin/approvals",
        text: DIV[q.division],
        right: { value: fmtNaira(q.total), sub: q.overrideNeed === "both" ? "Both directors" : "A director" },
      })),
  },
});
const overdueList = (orders, DIV) => ({
  title: "Overdue orders",
  body: {
    kind: "rows",
    empty: "No overdue orders.",
    rows: overdueOrders(orders)
      .slice(0, 8)
      .map((x) => ({ ...orderLink(x), text: DIV[x.division], right: { text: `due ${x.dueDate}`, tone: "danger" } })),
  },
});
function funnelPanel(requests, quotes) {
  const f = funnel(requests, quotes);
  return {
    title: "From request to order",
    badge: f.rate !== null ? { tone: "info", label: `${f.rate}% quotes accepted` } : undefined,
    body: {
      kind: "list",
      rows: [
        { label: "Requests", value: f.requests },
        { label: "Quoted", value: f.quoted },
        { label: "Accepted", value: f.accepted },
        { label: "Converted to orders", value: f.converted },
      ],
    },
  };
}

export function groupBlocks(data, DIV, now = Date.now()) {
  const { settings: s, requests, orders, quotes, payments, orderDivision, donations } = data,
    may = data.may || {};
  const sla = slaStats(requests, s.schedule, s.responseTargetMinutes, now);
  const rev = revenueByDivision(payments, orderDivision, now - 30 * DAY),
    revTotal = sum(Object.values(rev));
  const openByDiv = countBy(requests.filter(open), (r) => r.division);
  const donated = sum(
    donations.filter((d) => d.status === "success" && (d.createdAt || 0) > now - 30 * DAY),
    (d) => d.amount
  );
  const pq = pendingQuotes(quotes).length;
  const figures = [
    {
      label: "New requests",
      value: requests.filter((r) => r.status === "new").length,
      icon: "list",
      href: "/admin/jobs?step=request",
    },
    {
      label: "Overdue (no response)",
      value: sla.overdue,
      tone: sla.overdue ? "danger" : "",
      icon: "clock",
      hint: `Target ${s.responseTargetMinutes} working minutes`,
    },
    may.orders && {
      label: "Active orders",
      value: orders.filter(isActiveOrder).length,
      icon: "box",
      href: "/admin/jobs",
    },
    { label: "Awaiting approval", value: pq, tone: pq ? "warning" : "", icon: "quote" },
    data.unpaidInvoices !== null && data.unpaidInvoices !== undefined
      ? {
          label: "Unpaid invoices",
          value: data.unpaidInvoices,
          format: "naira",
          icon: "wallet",
          hint: "From the ledger",
          href: may.invoices ? "/admin/finance/invoices" : undefined,
        }
      : may.orders && { label: "Owed on active orders", value: receivables(orders), format: "naira", icon: "wallet" },
    may.payments && {
      label: "Cash received, last 30 days",
      value: revTotal,
      format: "naira",
      icon: "chart",
      hint: may.finance ? "Payments recorded; invoiced income is on Finance" : "Payments recorded",
      href: may.finance ? "/admin/finance" : undefined,
    },
    {
      label: "Avg first response",
      value: sla.avgFirstResponse === null ? "–" : `${sla.avgFirstResponse} min`,
      icon: "clock",
    },
    may.donations && { label: "Donations, last 30 days", value: donated, format: "naira", icon: "heart" },
  ].filter(Boolean);
  const panels = [
    { title: "New requests, last 14 days", body: bars(requests, (r) => r.createdMs) },
    {
      title: "Open requests by division",
      body: { kind: "list", rows: Object.entries(openByDiv).map(([k, v]) => ({ label: DIV[k] || k, value: v })) },
    },
    may.payments && {
      title: "Cash received by division (30 days)",
      body: {
        kind: "list",
        format: "naira",
        empty: "No payments recorded.",
        rows: Object.entries(rev).map(([k, v]) => ({ label: DIV[k] || k, value: v })),
      },
    },
    funnelPanel(requests, quotes),
    approvals(quotes, Number(s.quoteTier1Limit), DIV),
    may.orders && overdueList(orders, DIV),
    (data.filings || []).length > 0 && {
      title: "Upcoming deadlines",
      action: { label: "Open", href: "/admin/governance" },
      body: {
        kind: "rows",
        rows: [...data.filings]
          .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
          .slice(0, 6)
          .map((f) => {
            const d = daysUntil(f.dueDate, todayISO(now));
            return {
              label: f.title,
              right: {
                text: d < 0 ? `${-d}d overdue` : d === 0 ? "today" : `in ${d}d`,
                tone: d < 0 ? "danger" : d <= 7 ? "warning" : "muted",
              },
            };
          }),
      },
    },
  ].filter(Boolean);
  const attention = [
    { label: "Requests past the response target", n: sla.overdue, href: "/admin/jobs?step=request" },
    { label: "Quotes awaiting approval", n: pq, href: "/admin/approvals" },
    ...(may.orders ? [{ label: "Overdue orders", n: overdueOrders(orders).length, href: "/admin/jobs" }] : []),
  ];
  return { attention, figures, panels };
}

export function financeBlocks(data, DIV, now = Date.now()) {
  const { orders, payments, orderDivision, donations, quotes, settings: s } = data;
  const rev30 = sum(
    payments.filter((p) => (p.at || 0) > now - 30 * DAY),
    (p) => p.amount
  );
  const active = orders.filter((o) => isActiveOrder(o) && o.total - o.paid > 0);
  const age = (o) => (now - (o.createdAt || now)) / DAY;
  const buckets = [
    ["0–30 days", (a) => a <= 30],
    ["31–60 days", (a) => a > 30 && a <= 60],
    ["Over 60 days", (a) => a > 60],
  ].map(([label, f]) => ({
    label,
    value: sum(
      active.filter((o) => f(age(o))),
      (o) => o.total - o.paid
    ),
  }));
  const owedAmt = {};
  active.forEach((o) => {
    owedAmt[o.division] = (owedAmt[o.division] || 0) + (o.total - o.paid);
  });
  const donated = donations.filter((d) => d.status === "success");
  const pq = pendingQuotes(quotes).length;
  return {
    figures: [
      {
        label: data.unpaidInvoices != null ? "Unpaid invoices" : "Owed on active orders",
        value: data.unpaidInvoices ?? receivables(orders),
        format: "naira",
        icon: "wallet",
        hint: data.unpaidInvoices != null ? "From the ledger" : undefined,
      },
      { label: "Cash received, last 30 days", value: rev30, format: "naira", icon: "chart" },
      { label: "Awaiting approval", value: pq, icon: "quote", tone: pq ? "warning" : "" },
      {
        label: "Donations confirmed",
        value: sum(donated, (d) => d.amount),
        format: "naira",
        icon: "heart",
        hint: `${donated.length} gifts (latest 300)`,
      },
    ],
    panels: [
      { title: "Receivables ageing", body: { kind: "list", rows: buckets, format: "naira" } },
      {
        title: "Owed by division",
        body: {
          kind: "list",
          format: "naira",
          empty: "Nothing owed.",
          rows: Object.entries(owedAmt).map(([k, v]) => ({ label: DIV[k] || k, value: v })),
        },
      },
      approvals(quotes, Number(s.quoteTier1Limit), DIV),
      {
        title: "Latest payments",
        span: 3,
        body: {
          kind: "rows",
          empty: "No payments recorded yet.",
          rows: payments.slice(0, 8).map((p) => ({
            label: p.ref,
            text: `${DIV[orderDivision[p.orderId]] || ""} · ${p.method}`,
            right: { value: fmtNaira(p.amount), sub: fmtDate(p.at) },
          })),
        },
      },
    ],
  };
}

const STAGE_GROUPS = {
  prints: [
    ["Design and proofing", ["awaiting_specs", "proof_sent", "proof_approved"]],
    ["In production", ["in_production"]],
    ["Finishing", ["quality_check", "ready"]],
  ],
};

export function divisionBlocks(data, DIV, slug, now = Date.now()) {
  const s = data.settings,
    may = data.may || {};
  const reqs = data.requests.filter((r) => r.division === slug),
    orders = data.orders.filter((o) => o.division === slug),
    quotes = data.quotes.filter((q) => q.division === slug);
  const sla = slaStats(reqs, s.schedule, s.responseTargetMinutes, now),
    today = todayISO(now),
    week = todayISO(now + 7 * DAY);
  const dueSoon = orders
    .filter((o) => isActiveOrder(o) && o.dueDate && o.dueDate >= today && o.dueDate <= week)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const stages = (ORDER_FLOW[slug] || ORDER_FLOW.core)
    .map((st) => ({ label: ORDER_STATUS[st], value: orders.filter((o) => o.status === st).length }))
    .filter((x) => x.value);
  const by = (st) => orders.filter((o) => o.status === st);
  const topServices = topN(
    countBy(
      reqs.filter((r) => r.serviceTitle),
      (r) => r.serviceTitle
    ),
    5
  ).map(([label, value]) => ({ label, value }));
  const orderRows = (items, empty) => ({
    kind: "rows",
    empty,
    rows: items
      .slice(0, 6)
      .map((o) => ({ ...orderLink(o), text: o.customer?.name, right: { text: o.dueDate || "", tone: "muted" } })),
  });
  const panels = [
    { title: "New requests, last 14 days", body: bars(reqs, (r) => r.createdMs) },
    may.orders && { title: "Orders by stage", body: { kind: "list", rows: stages, empty: "No active orders." } },
    funnelPanel(reqs, quotes),
    approvals(quotes, Number(s.quoteTier1Limit), DIV),
    may.orders && { title: "Due this week", body: orderRows(dueSoon, "Nothing due this week.") },
  ];
  if (slug === "prints") {
    panels.push({
      title: "Artwork waiting",
      body: {
        kind: "rows",
        empty: "No artwork requests waiting.",
        rows: reqs
          .filter((r) => ["changes_needed", "layout_help", "full_design"].includes(r.artworkStatus) && open(r))
          .slice(0, 6)
          .map((r) => ({ ...reqRow(r), right: { text: r.artworkStatus.replace(/_/g, " "), tone: "muted" } })),
      },
    });
    if (may.orders)
      panels.push({
        title: "Production stages",
        body: {
          kind: "list",
          rows: STAGE_GROUPS.prints.map(([label, sts]) => ({
            label,
            value: orders.filter((o) => sts.includes(o.status)).length,
          })),
        },
      });
  }
  if (slug === "multimedia" && may.orders)
    panels.push(
      {
        title: "Shoot calendar",
        body: orderRows(
          by("shoot_scheduled").sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate))),
          "No shoots scheduled."
        ),
      },
      { title: "Editing queue", body: orderRows(by("editing"), "Nothing in editing.") },
      { title: "With the client for review", body: orderRows(by("client_review"), "Nothing awaiting review.") }
    );
  if (slug === "apparel" && may.orders)
    panels.push(
      { title: "Production queue", body: orderRows(by("in_production"), "Nothing in production.") },
      { title: "Sizes still to confirm", body: orderRows(by("awaiting_specs"), "No orders waiting on sizes.") },
      { title: "Ready for pickup or delivery", body: orderRows(by("ready"), "Nothing ready.") }
    );
  if (slug === "aid") {
    if (may.donations) {
      const ok = data.donations.filter((d) => d.status === "success");
      panels.push({
        title: "Donations",
        body: {
          kind: "rows",
          big: ok.length ? fmtNaira(sum(ok, (d) => d.amount)) : undefined,
          empty: "No confirmed donations yet.",
          rows: ok.slice(0, 5).map((d) => ({
            label: d.anonymous ? "Anonymous" : d.name || d.email,
            right: { text: fmtNaira(d.amount) },
          })),
        },
      });
    }
    panels.push({
      title: "Partnership and volunteer leads",
      body: {
        kind: "rows",
        empty: "No open leads.",
        rows: reqs
          .filter((r) => ["new", "contacted"].includes(r.status))
          .slice(0, 6)
          .map((r) => ({ ...reqRow(r), right: { text: r.answers?.type || "", tone: "muted" } })),
      },
    });
  }
  panels.push({ title: "Most requested services", body: { kind: "list", rows: topServices, empty: "No data yet." } });
  return {
    figures: [
      {
        label: "New requests",
        value: reqs.filter((r) => r.status === "new").length,
        icon: "list",
        href: `/admin/jobs?step=request&division=${slug}`,
      },
      {
        label: "Overdue (no response)",
        value: sla.overdue,
        tone: sla.overdue ? "danger" : "",
        icon: "clock",
        hint: sla.avgFirstResponse === null ? undefined : `Average response ${sla.avgFirstResponse} min`,
      },
      may.orders && {
        label: "Active orders",
        value: orders.filter(isActiveOrder).length,
        icon: "box",
        href: `/admin/jobs?division=${slug}`,
      },
      may.orders && {
        label: "Due in 7 days",
        value: dueSoon.length,
        icon: "calendar",
        tone: dueSoon.length ? "warning" : "",
      },
    ].filter(Boolean),
    panels: panels.filter(Boolean),
  };
}

export function queueBlocks(data, DIV, uid, now = Date.now()) {
  const s = data.settings,
    mine = data.requests.filter((r) => r.assignedTo === uid && open(r)),
    unassigned = data.requests.filter((r) => r.status === "new" && !r.assignedTo);
  const wait = (r) => Math.round(businessMinutesBetween(r.createdMs, now, s.schedule));
  const row = (r) => ({
    ...reqRow(r),
    text: `${r.contact?.name || ""} · ${DIV[r.division] || ""}`,
    right: {
      badge:
        r.status === "new" && !r.firstResponseAt
          ? {
              tone:
                wait(r) >= s.responseTargetMinutes ? "danger" : wait(r) >= s.warnAfterMinutes ? "warning" : "success",
              label: `${wait(r)} min`,
            }
          : { tone: statusTone("request", r.status), label: REQUEST_STATUS[r.status] },
    },
  });
  return {
    figures: [
      {
        label: "Unassigned new requests",
        value: unassigned.length,
        tone: unassigned.length ? "warning" : "",
        icon: "list",
      },
      { label: "Assigned to me", value: mine.length, icon: "user" },
      {
        label: "Overdue",
        value: [...mine, ...unassigned].filter(
          (r) => r.status === "new" && !r.firstResponseAt && wait(r) >= s.responseTargetMinutes
        ).length,
        tone: "danger",
        icon: "clock",
      },
    ],
    panels: [
      {
        title: "Unassigned, newest first",
        body: { kind: "rows", empty: "All caught up.", rows: unassigned.slice(0, 10).map(row) },
      },
      {
        title: "Assigned to me",
        body: { kind: "rows", empty: "Nothing assigned to you.", rows: mine.slice(0, 10).map(row) },
      },
    ],
  };
}

export function myWorkBlocks(data, DIV, uid, now = Date.now()) {
  const reqs = data.requests.filter((r) => r.assignedTo === uid && open(r)),
    orders = data.orders.filter((o) => o.assignedTo === uid && isActiveOrder(o)),
    tasks = (data.myTasks || []).filter((t) => t.status !== "done");
  const panels = [
    {
      title: "My requests",
      body: {
        kind: "rows",
        empty: "Nothing assigned to you.",
        rows: reqs.slice(0, 10).map((r) => ({
          ...reqRow(r),
          text: r.contact?.name,
          right: { badge: { tone: statusTone("request", r.status), label: REQUEST_STATUS[r.status] } },
        })),
      },
    },
    {
      title: "My orders",
      body: {
        kind: "rows",
        empty: "No orders assigned to you.",
        rows: orders.slice(0, 10).map((o) => ({
          ...orderLink(o),
          text: o.dueDate ? `due ${o.dueDate}` : "",
          right: { badge: { tone: statusTone("order", o.status), label: ORDER_STATUS[o.status] } },
        })),
      },
    },
  ];
  if ((data.myTasks || []).length > 0)
    panels.push({
      title: "My tasks",
      span: 2,
      action: { label: "Open tasks", href: "/admin/tasks" },
      body: {
        kind: "rows",
        rows: tasks.slice(0, 8).map((t) => ({
          label: t.title,
          right: { text: t.dueDate || "", tone: t.dueDate && t.dueDate < todayISO(now) ? "danger" : "muted" },
        })),
      },
    });
  return {
    figures: [
      { label: "Requests assigned to me", value: reqs.length, icon: "list" },
      { label: "Orders assigned to me", value: orders.length, icon: "box" },
      { label: "Open tasks", value: tasks.length, icon: "task", href: "/admin/tasks" },
    ],
    panels,
  };
}

export function systemBlocks(data, now = Date.now()) {
  const sys = data.sys || { health: {}, pendingFiles: 0, notifications: [], activity: [] };
  const age = (ms) => (ms ? `${Math.round((now - ms) / 60000)} min ago` : "never");
  // Only the last day: an old problem that is already solved must not keep the page red.
  const failed = sys.notifications.filter((n) => String(n.status).startsWith("failed") && now - n.at < 86400000);
  const stale = (ms) => !ms || now - ms > 20 * 60000;
  const jobs = [
    ["Response-time reminders", sys.health.sla?.at],
    ["Virus-scan retries", sys.health.scan?.at],
  ];
  return {
    figures: [
      ...jobs.map(([label, at]) => ({
        label,
        value: age(at),
        tone: stale(at) ? "warning" : "",
        icon: "clock",
        hint: "Should run every 5 minutes",
      })),
      {
        label: "Files waiting to be scanned",
        value: sys.pendingFiles,
        tone: sys.pendingFiles ? "warning" : "",
        icon: "shield",
      },
      {
        label: "Failed emails (last 24 hours)",
        value: failed.length,
        tone: failed.length ? "danger" : "",
        icon: "mail",
      },
    ],
    panels: [
      {
        title: "Switches",
        note: "Change switches under Settings.",
        body: {
          kind: "rows",
          rows: [
            {
              label: "Online donations",
              right: {
                badge: {
                  tone: data.settings.donationsEnabled ? "success" : "neutral",
                  label: data.settings.donationsEnabled ? "Open" : "Closed",
                },
              },
            },
            {
              label: "Email sending",
              right: {
                badge: {
                  tone: failed.length ? "danger" : "success",
                  label: failed.length ? "Check provider" : "No recent failures",
                },
              },
            },
          ],
        },
      },
      {
        title: "Recent activity",
        action: { label: "All", href: "/admin/activity" },
        body: { kind: "activity", rows: sys.activity.slice(0, 8).map(activityRow) },
      },
    ],
  };
}

/** Blocks for one lens id ("group", "finance", "division:prints", "queue", "mywork", "system"). */
export function homeBlocks(lens, data, DIV, uid, now = Date.now()) {
  if (lens === "group") return groupBlocks(data, DIV, now);
  if (lens === "finance") return financeBlocks(data, DIV, now);
  if (lens.startsWith("division:")) return divisionBlocks(data, DIV, lens.split(":")[1], now);
  if (lens === "queue") return queueBlocks(data, DIV, uid, now);
  if (lens === "system") return systemBlocks(data, now);
  return myWorkBlocks(data, DIV, uid, now);
}

/** Figures in the person's saved order (Arrange), unknown ones after. */
export function arranged(items, order, key = (i) => String(i.label)) {
  if (!Array.isArray(order) || !order.length) return items;
  const pos = new Map(order.map((k, i) => [k, i]));
  return [...items].sort((a, b) => (pos.get(key(a)) ?? 1e9) - (pos.get(key(b)) ?? 1e9));
}
