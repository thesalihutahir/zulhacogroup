// Shapes data for the Android admin app (/api/app/*): small, flat rows with only what a phone screen shows.
// Pure functions, so they can be tested without a database.
import { isActiveOrder, overdueOrders, todayISO } from "./metrics.js";

const ms = (v) => (typeof v === "number" ? v : v?._seconds ? v._seconds * 1000 : null);
export const OPEN_REQUEST = ["new", "contacted", "quoted", "accepted"];

export const requestRow = (r) => ({
  id: r.id,
  ref: r.ref,
  name: r.contact?.name || "",
  phone: r.contact?.phone || "",
  division: r.division,
  divisionLabel: r.divisionLabel || r.division,
  service: r.serviceTitle || "",
  status: r.status,
  source: r.assisted || r.createdByStaff ? r.source || "walk-in" : "online",
  assignedName: r.assignedName || "",
  createdMs: r.createdMs || ms(r.createdAt),
  deadline: r.deadline || null,
});

export const orderRow = (o) => ({
  id: o.id,
  ref: o.ref,
  name: o.customer?.name || "",
  phone: o.customer?.phone || "",
  division: o.division,
  divisionLabel: o.divisionLabel || o.division,
  title: o.title || o.serviceTitle || "",
  status: o.status,
  total: Number(o.total) || 0,
  paid: Number(o.paid) || 0,
  dueDate: o.dueDate || null,
  assignedName: o.assignedName || "",
  createdMs: o.createdMs || ms(o.createdAt),
});

export const taskRow = (t) => ({
  id: t.id,
  title: t.title,
  status: t.status,
  dueDate: t.dueDate || null,
  division: t.division || null,
  priority: t.priority || null,
  checklist: Array.isArray(t.checklist) ? t.checklist : [],
  notes: t.notes || t.description || "",
});

export const leadRow = (l) => ({
  id: l.id,
  name: l.name,
  phone: l.phone,
  need: l.need,
  division: l.division,
  contactBy: l.contactBy,
  createdMs: l.createdMs,
});

/** The Today screen: a few figures and the things that need someone now. `null` inputs are left out. */
export function todaySummary({
  requests = null,
  orders = null,
  tasks = null,
  leads = null,
  unpaid = null,
  now = Date.now(),
}) {
  const tiles = [];
  if (requests) {
    tiles.push({
      key: "new",
      label: "New requests",
      value: requests.filter((r) => r.status === "new").length,
      tab: "requests",
      tone: "info",
    });
    tiles.push({
      key: "open",
      label: "Open requests",
      value: requests.filter((r) => OPEN_REQUEST.includes(r.status)).length,
      tab: "requests",
    });
  }
  if (orders) {
    tiles.push({ key: "active", label: "Active orders", value: orders.filter(isActiveOrder).length, tab: "orders" });
    tiles.push({
      key: "ready",
      label: "Ready to hand over",
      value: orders.filter((o) => o.status === "ready").length,
      tab: "orders",
      tone: "success",
    });
    tiles.push({
      key: "overdue",
      label: "Past due date",
      value: overdueOrders(orders, todayISO(now)).length,
      tab: "orders",
      tone: "danger",
    });
  }
  if (unpaid !== null) tiles.push({ key: "unpaid", label: "Unpaid invoices", value: unpaid, money: true });
  if (tasks)
    tiles.push({
      key: "tasks",
      label: "My open tasks",
      value: tasks.filter((t) => t.status !== "done").length,
      tab: "tasks",
    });
  if (leads)
    tiles.push({
      key: "callbacks",
      label: "Call-backs waiting",
      value: leads.length,
      tab: "callbacks",
      tone: leads.length ? "warning" : undefined,
    });
  const needsReply = (requests || [])
    .filter((r) => r.status === "new")
    .sort((a, b) => (a.createdMs || 0) - (b.createdMs || 0))
    .slice(0, 5)
    .map(requestRow);
  const myTasks = (tasks || [])
    .filter((t) => t.status !== "done")
    .sort((a, b) => String(a.dueDate || "9999").localeCompare(String(b.dueDate || "9999")))
    .slice(0, 5)
    .map(taskRow);
  return { tiles, needsReply, myTasks };
}
