import "server-only";
import { db, snap } from "./firebase-admin";
import { can, visibleDivisions } from "./rbac";
import { isSystemAccount } from "./core/roles.js";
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
  if (can(staff, "payments:view") && visibleDivisions(staff, "payments:view") === null) L.push({ id: "finance", label: "Collections" });
  const dv = visibleDivisions(staff, "reports:view_division");
  const allowed = dv === null ? divisions.map((d) => d.slug) : dv.filter((d) => divisions.some((x) => x.slug === d));
  allowed.forEach((slug) => L.push({ id: `division:${slug}`, label: divisions.find((d) => d.slug === slug).name.replace("Zulhaco ", "") }));
  if (can(staff, "requests:edit")) L.push({ id: "queue", label: "My queue" });
  if (can(staff, "system:view")) L.push({ id: "system", label: "System" });
  if (!isSystemAccount(staff)) L.push({ id: "mywork", label: "My work" });
  return L;
}

const WANT = { group: ["requests", "orders", "quotes", "payments", "donations", "filings"], finance: ["orders", "payments", "quotes", "donations"], queue: ["requests"], mywork: ["mine", "tasks"], system: ["sys"] };
const wantsFor = (lens) => (!lens ? Object.values(WANT).flat() : lens.startsWith("division:") ? ["requests", "orders", "quotes", ...(lens.endsWith(":aid") ? ["donations"] : [])] : WANT[lens] || []);

/** The data a dashboard needs, and nothing more: each lens loads only its own pieces (every read costs money and time). */
export async function loadDashData(staff, lens) {
  const want = new Set(wantsFor(lens)), has = (x) => want.has(x), settings = await getSettings();
  const visQ = visibleDivisions(staff, "requests:view");
  const mine = has("mine");
  const [requests, orders] = await Promise.all([
    has("requests") ? safe(() => listRequests(staff, 300)) : mine ? safe(async () => (await db().collection("requests").where("assignedTo", "==", staff.uid).limit(100).get()).docs.map(snap)) : [],
    has("orders") ? safe(() => listOrders(staff, 300)) : mine ? safe(async () => (await db().collection("orders").where("assignedTo", "==", staff.uid).limit(100).get()).docs.map(snap)) : [],
  ]);
  const quotes = has("quotes") ? (await safe(async () => (await db().collection("quotes").orderBy("createdAt", "desc").limit(300).get()).docs.map(snap))).filter((q) => inDiv(visQ, q.division)) : [];
  const payments = has("payments") && can(staff, "payments:view") ? await safe(async () => (await db().collection("payments").orderBy("at", "desc").limit(300).get()).docs.map(snap)) : [];
  const donations = has("donations") && can(staff, "donations:view") ? await safe(async () => (await db().collection("donations").orderBy("createdAt", "desc").limit(300).get()).docs.map(snap)) : [];
  const orderDivision = Object.fromEntries(orders.map((o) => [o.id, o.division]));
  const sys = has("sys") && can(staff, "system:view") ? await safe(async () => {
    const [health, pending, notes, act] = await Promise.all([
      db().collection("system").doc("health").get(),
      db().collection("files").where("status", "==", "pending").limit(100).get(),
      db().collection("notifications").orderBy("at", "desc").limit(100).get(),
      db().collection("activity").orderBy("at", "desc").limit(25).get(),
    ]);
    return { health: health.exists ? snap(health) : {}, pendingFiles: pending.size, notifications: notes.docs.map(snap), activity: act.docs.map(snap) };
  }, null) : null;
  const myTasks = has("tasks") && settings.modules?.tasks !== false && can(staff, "tasks:view_own") ? await safe(async () => (await db().collection("tasks").where("assignedTo", "==", staff.uid).limit(100).get()).docs.map(snap)) : [];
  const filings = has("filings") && can(staff, "governance:filings") ? await safe(async () => (await db().collection("filings").where("status", "==", "open").limit(100).get()).docs.map(snap)) : [];
  return { settings, myTasks, filings, requests, orders, quotes, payments: payments.filter((p) => (orderDivision[p.orderId] ? inDiv(visQ, orderDivision[p.orderId]) : !visQ)), donations, orderDivision, sys };
}

/** What one division achieved in one month: requests, orders, revenue received, response time and quote acceptance. */
export async function divisionMonthStats(division, month) {
  const { monthActuals } = await import("./core/metrics.js");
  const [requests, orders, quotes] = await Promise.all([
    safe(async () => (await db().collection("requests").where("division", "==", division).limit(2000).get()).docs.map(snap)),
    safe(async () => (await db().collection("orders").where("division", "==", division).limit(2000).get()).docs.map(snap)),
    safe(async () => (await db().collection("quotes").where("division", "==", division).limit(2000).get()).docs.map(snap)),
  ]);
  const ids = new Set(orders.map((o) => o.id));
  const payments = (await safe(async () => (await db().collection("payments").orderBy("at", "desc").limit(3000).get()).docs.map(snap))).filter((p) => ids.has(p.orderId));
  return monthActuals({ requests, orders, payments, quotes, division, month });
}
