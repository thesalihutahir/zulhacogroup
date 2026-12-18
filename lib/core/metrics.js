import { businessMinutesBetween } from "../hours.js";

export const DAY = 86400000;
const WAT = 3600000;
export const countBy = (arr, fn) =>
  arr.reduce((m, x) => {
    const k = fn(x);
    m[k] = (m[k] || 0) + 1;
    return m;
  }, {});
export const sum = (arr, fn = (x) => x) => arr.reduce((s, x) => s + (Number(fn(x)) || 0), 0);
export const todayISO = (now = Date.now()) => new Date(now + WAT).toISOString().slice(0, 10);

/** Items per Lagos-time day for the last `days` days, oldest first. */
export function byDay(items, getMs, days = 14, now = Date.now()) {
  const start = Math.floor((now + WAT) / DAY) * DAY - (days - 1) * DAY;
  const out = Array.from({ length: days }, (_, i) => ({
    day: new Date(start + i * DAY).toISOString().slice(5, 10),
    n: 0,
  }));
  for (const it of items) {
    const ms = getMs(it);
    if (!ms) continue;
    const i = Math.floor((ms + WAT - start) / DAY);
    if (i >= 0 && i < days) out[i].n++;
  }
  return out;
}
/** Waiting / overdue counts and the average first response time (minutes) for requests. */
export function slaStats(requests, schedule, target, now = Date.now()) {
  const fresh = requests.filter((r) => r.status === "new" && !r.firstResponseAt);
  const mins = fresh.map((r) => businessMinutesBetween(r.createdMs, now, schedule));
  const answered = requests
    .filter((r) => r.firstResponseMs && r.createdMs)
    .slice(0, 50)
    .map((r) => (r.firstResponseMs - r.createdMs) / 60000);
  return {
    waiting: fresh.length,
    overdue: mins.filter((m) => m >= target).length,
    avgFirstResponse: answered.length ? Math.round(sum(answered) / answered.length) : null,
  };
}
/** Requests that became quotes, accepted quotes, orders. */
export function funnel(requests, quotes) {
  const sent = new Set(
    quotes.filter((q) => ["sent", "accepted", "rejected", "superseded"].includes(q.status)).map((q) => q.requestId)
  );
  const accepted = new Set(quotes.filter((q) => q.status === "accepted").map((q) => q.requestId));
  const converted = requests.filter((r) => r.status === "converted").length;
  return {
    requests: requests.length,
    quoted: sent.size,
    accepted: accepted.size,
    converted,
    rate: sent.size ? Math.round((accepted.size / sent.size) * 100) : null,
  };
}
export const isActiveOrder = (o) => !["completed", "cancelled"].includes(o.status);
export const receivables = (orders) => sum(orders.filter(isActiveOrder), (o) => Math.max(0, o.total - o.paid));
export const overdueOrders = (orders, today = todayISO()) =>
  orders.filter((o) => isActiveOrder(o) && o.dueDate && o.dueDate < today);
/** Payments recorded since `sinceMs`, grouped by the division of their order. */
export function revenueByDivision(payments, orderDivision, sinceMs) {
  const out = {};
  for (const p of payments)
    if ((p.at || 0) >= sinceMs) {
      const d = orderDivision[p.orderId] || "group";
      out[d] = (out[d] || 0) + (Number(p.amount) || 0);
    }
  return out;
}
export const topN = (counts, n = 5) =>
  Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n);

/** "YYYY-MM" -> [startMs, endMs) in Lagos time. */
export function monthBounds(month) {
  const [y, m] = month.split("-").map(Number);
  return [Date.UTC(y, m - 1, 1) - WAT, Date.UTC(y, m, 1) - WAT];
}
export const currentMonth = (now = Date.now()) => new Date(now + WAT).toISOString().slice(0, 7);
/** What a division actually achieved in a month (used against targets and in monthly reports). */
export function monthActuals({ requests, orders, payments, quotes, division, month }) {
  const [a, b] = monthBounds(month),
    inM = (ms) => ms >= a && ms < b;
  const reqs = requests.filter((r) => r.division === division && inM(r.createdMs || 0));
  const ords = orders.filter((o) => o.division === division && inM(o.createdAt || 0));
  const orderIds = new Set(orders.filter((o) => o.division === division).map((o) => o.id));
  const revenue = sum(
    payments.filter((p) => orderIds.has(p.orderId) && inM(p.at || 0)),
    (p) => p.amount
  );
  const answered = reqs.filter((r) => r.firstResponseMs).map((r) => (r.firstResponseMs - r.createdMs) / 60000);
  const qs = quotes.filter((q) => q.division === division && inM(q.createdAt || 0));
  const sent = qs.filter((q) => ["sent", "accepted", "rejected", "superseded"].includes(q.status)).length,
    acc = qs.filter((q) => q.status === "accepted").length;
  return {
    requests: reqs.length,
    orders: ords.length,
    revenue,
    responseMinutes: answered.length ? Math.round(sum(answered) / answered.length) : null,
    quoteAcceptRate: sent ? Math.round((acc / sent) * 100) : null,
  };
}
/** Progress (0-100) towards a target; for "lower is better" metrics (response time) the ratio is inverted. */
export function progress(actual, target, lowerIsBetter = false) {
  if (!target || actual === null || actual === undefined) return null;
  return Math.max(
    0,
    Math.min(
      100,
      Math.round(lowerIsBetter ? (actual <= target ? 100 : (target / actual) * 100) : (actual / target) * 100)
    )
  );
}

/** Requests, orders and order value credited to each lead source (or campaign code). */
export function attributionStats(requests, orders, keyOf) {
  const orderValue = {};
  orders.forEach((o) => {
    orderValue[o.requestId] = (orderValue[o.requestId] || 0) + (Number(o.total) || 0);
  });
  const out = {};
  for (const r of requests) {
    const k = keyOf(r);
    if (!k) continue;
    const e = out[k] || (out[k] = { key: k, requests: 0, won: 0, value: 0 });
    e.requests++;
    if (["accepted", "converted"].includes(r.status)) e.won++;
    e.value += orderValue[r.id] || 0;
  }
  return Object.values(out).sort((a, b) => b.requests - a.requests);
}
