// The Jobs list: one row per job, whatever step it is on. Pure, so the website (/admin/jobs) and the Android app
// (/api/app/jobs) show the same rows, counts and filters.
import { jobStep, owedOn, JOB_STEPS } from "./job-flow.js";

const digits = (s) => String(s || "").replace(/\D/g, "");

/** "500 A5 flyers, both sides" (and "+ 1 more" when there are several lines). */
export function itemsSummary(items) {
  const real = (items || []).filter((i) => i.kind !== "design" && i.description);
  if (!real.length) return items?.[0]?.description || "";
  const [a] = real;
  const first = Number(a.qty) > 0 ? `${Number(a.qty).toLocaleString("en-NG")} ${a.description}` : a.description;
  return (real.length > 1 ? `${first} + ${real.length - 1} more` : first).slice(0, 140);
}

const ICON = {
  request: "list",
  quote: "quote",
  payment: "wallet",
  design: "image",
  production: "printer",
  ready: "check",
  done: "check",
};
const TONE = {
  request: "danger",
  quote: "info",
  payment: "warning",
  design: "info",
  production: "warning",
  ready: "success",
  done: "neutral",
};
const LABEL = Object.fromEntries(JOB_STEPS.map((s) => [s.id, s.label]));

/** "2026-12-30" → "Wed 30 Dec". Other text (a customer's own words) is returned as it is. */
export function shortDay(v) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v || "")) return v || "";
  return new Date(`${v}T12:00:00Z`)
    .toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
    .replace(",", "");
}

/** Today in Lagos as YYYY-MM-DD. */
export const today = (now = Date.now()) => new Date(now + 3600000).toISOString().slice(0, 10);

/** One row. r: the request (or null when only the order is visible), o: its order or null. */
export function jobRow(r, o, now = Date.now()) {
  const at = jobStep(r, o),
    contact = o?.customer || r?.contact || {},
    due = o?.dueDate || r?.deadline || "",
    total = o ? Number(o.total) || 0 : r?.quoteTotal != null ? Number(r.quoteTotal) : null,
    open = !at.stopped && at.step !== "done";
  return {
    id: o?.requestId || r?.id,
    orderId: o?.id || null,
    ref: o?.ref || r?.ref || "",
    name: contact.name || o?.customerEmail || r?.customerEmail || "No name",
    organisation: contact.organisation || "",
    phone: contact.phone || "",
    what: o?.summary || r?.summary || r?.serviceTitle || o?.serviceTitle || r?.divisionLabel || o?.divisionLabel || "",
    division: o?.division || r?.division || "",
    divisionLabel: o?.divisionLabel || r?.divisionLabel || "",
    online: !!r && !r.assisted,
    due,
    dueLabel: shortDay(due),
    late: open && at.step !== "ready" && /^\d{4}-\d{2}-\d{2}$/.test(due) && due < today(now),
    total,
    owed: o ? owedOn(o) : null,
    step: at.stopped ? "stopped" : at.step,
    stepLabel: at.stopped ? "Stopped" : at.held ? `${LABEL[at.step]}, on hold` : LABEL[at.step],
    tone: at.stopped ? "neutral" : at.held ? "warning" : TONE[at.step],
    icon: at.stopped ? "close" : ICON[at.step],
    held: at.held,
    createdMs: r?.createdMs || o?.createdMs || o?.createdAt || 0,
  };
}

/**
 * Requests and orders as one list, newest first. An order whose request is not in the list (older than the newest
 * few hundred, or not visible to this person) still gets its row. A request that became an order this person may not
 * see is left out rather than shown on the wrong step.
 */
export function jobRows(requests, orders, now = Date.now()) {
  const byRequest = new Map(orders.map((o) => [o.requestId, o]));
  const seen = new Set();
  const rows = [];
  for (const r of requests) {
    const o = byRequest.get(r.id) || null;
    if (!o && r.status === "converted") continue;
    seen.add(r.id);
    rows.push(jobRow(r, o, now));
  }
  for (const o of orders) if (!seen.has(o.requestId)) rows.push(jobRow(null, o, now));
  return rows.sort((a, b) => b.createdMs - a.createdMs);
}

/** The filter chips. "All" means every job still open; stopped jobs get a chip only when there are some. */
export function jobChips(rows) {
  const n = (id) => rows.filter((r) => r.step === id).length;
  const stopped = n("stopped");
  return [
    { id: "", label: "All", badge: rows.filter(isOpen).length },
    ...JOB_STEPS.map((s) => ({ id: s.id, label: s.label, badge: s.id === "done" ? 0 : n(s.id) })),
    ...(stopped ? [{ id: "stopped", label: "Stopped", badge: 0 }] : []),
  ];
}
export const isOpen = (r) => r.step !== "done" && r.step !== "stopped";

/** step "" = open jobs; a search looks through every step so a finished job can still be found. */
export function filterJobs(rows, { q = "", step = "", division = "" } = {}) {
  const needle = q.trim().toLowerCase(),
    num = digits(needle);
  return rows.filter(
    (r) =>
      (!division || r.division === division) &&
      (step ? r.step === step : needle ? true : isOpen(r)) &&
      (!needle ||
        `${r.ref} ${r.name} ${r.organisation} ${r.what}`.toLowerCase().includes(needle) ||
        (num.length >= 4 && digits(r.phone).includes(num)))
  );
}
