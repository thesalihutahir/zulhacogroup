import "server-only";
import { db, snap } from "./firebase-admin";
import { can, visibleDivisions } from "./rbac";
import { listRequests, listOrders } from "./queries";
import { getSettings } from "./settings";
import { divisions } from "./content";

const inDiv = (vis, d) => !vis || vis.includes(d) || d === "group";
const safe = async (fn, fallback = []) => { try { return await fn(); } catch { return fallback; } };

/** Which dashboards (lenses) this person may open, best default first. */
export function lensesFor(staff) {
  const L = [];
  const gv = visibleDivisions(staff, "reports:view_group");
  if (can(staff, "reports:view_group") && gv === null) L.push({ id: "group", label: "Group overview" });
  if (can(staff, "payments:view") && visibleDivisions(staff, "payments:view") === null) L.push({ id: "finance", label: "Finance" });
  const dv = visibleDivisions(staff, "reports:view_division");
  const allowed = dv === null ? divisions.map((d) => d.slug) : dv.filter((d) => divisions.some((x) => x.slug === d));
  allowed.forEach((slug) => L.push({ id: `division:${slug}`, label: divisions.find((d) => d.slug === slug).name.replace("Zulhaco ", "") }));
  if (can(staff, "requests:edit")) L.push({ id: "queue", label: "My queue" });
  if (can(staff, "system:view")) L.push({ id: "system", label: "System" });
  L.push({ id: "mywork", label: "My work" });
  return L;
}

/** One shared bundle of data for every dashboard (each query is capped). */
export async function loadDashData(staff) {
  const settings = await getSettings();
  const vq = visibleDivisions(staff, "quotes:create") ?? visibleDivisions(staff, "quotes:approve");
  const [requests, orders] = await Promise.all([safe(() => listRequests(staff, 400)), safe(() => listOrders(staff, 400))]);
  const needQuotes = can(staff, "quotes:create") || can(staff, "quotes:approve") || can(staff, "quotes:approve_executive") || can(staff, "reports:view_group") || can(staff, "reports:view_division");
  const quotes = needQuotes ? await safe(async () => (await db().collection("quotes").limit(500).get()).docs.map(snap)) : [];
  const visQ = visibleDivisions(staff, "requests:view");
  const quotesVis = quotes.filter((q) => inDiv(visQ, q.division));
  const payments = can(staff, "payments:view") ? await safe(async () => (await db().collection("payments").orderBy("at", "desc").limit(500).get()).docs.map(snap)) : [];
  const donations = can(staff, "donations:view") ? await safe(async () => (await db().collection("donations").orderBy("createdAt", "desc").limit(300).get()).docs.map(snap)) : [];
  const orderDivision = Object.fromEntries(orders.map((o) => [o.id, o.division]));
  const sys = can(staff, "system:view") ? await safe(async () => {
    const [health, pending, notes, act] = await Promise.all([
      db().collection("system").doc("health").get(),
      db().collection("files").where("status", "==", "pending").limit(100).get(),
      db().collection("notifications").orderBy("at", "desc").limit(100).get(),
      db().collection("activity").orderBy("at", "desc").limit(25).get(),
    ]);
    return { health: health.exists ? snap(health) : {}, pendingFiles: pending.size, notifications: notes.docs.map(snap), activity: act.docs.map(snap) };
  }, null) : null;
  const myTasks = settings.modules?.tasks !== false && can(staff, "tasks:view_own") ? await safe(async () => (await db().collection("tasks").where("assignedTo", "==", staff.uid).limit(100).get()).docs.map(snap)) : [];
  const filings = can(staff, "governance:filings") ? await safe(async () => (await db().collection("filings").where("status", "==", "open").limit(100).get()).docs.map(snap)) : [];
  return { settings, myTasks, filings, requests, orders, quotes: quotesVis, payments: payments.filter((p) => orderDivision[p.orderId] ? inDiv(visQ, orderDivision[p.orderId]) : !visQ), donations, orderDivision, sys };
}

/** Raw monthly numbers for one division (used by the targets page and the monthly report). */
export async function divisionMonthStats(division, month) {
  const { monthActuals } = await import("./core/metrics.js");
  const q = (c) => safe(async () => (await db().collection(c).where("division", "==", division).limit(1000).get()).docs.map(snap));
  const [requests, orders, quotes, allPayments] = await Promise.all([q("requests"), q("orders"), q("quotes"), safe(async () => (await db().collection("payments").orderBy("at", "desc").limit(1000).get()).docs.map(snap))]);
  return monthActuals({ requests, orders, payments: allPayments, quotes, division, month });
}
