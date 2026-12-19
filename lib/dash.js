import "server-only";
import { db, snap } from "./firebase-admin";
import { can, visibleDivisions } from "./rbac";
import { isSystemAccount } from "./core/roles.js";
import { listRequests, listOrders } from "./queries";
import { getSettings } from "./settings";
import { divisions } from "./content";
import { loadBalances } from "./ledger";

const inDiv = (vis, d) => !vis || vis.includes(d) || d === "group";
const safe = async (fn, fallback = []) => {
  try {
    return await fn();
  } catch (e) {
    console.error("dashboard read", e.message);
    return fallback;
  }
};
/** Like safe(), but records what failed or hit its limit so the dashboard can say so instead of showing zeros. */
const watched =
  (notes) =>
  async (label, fn, fallback = [], limit = 0) => {
    try {
      const r = await fn();
      if (limit && Array.isArray(r) && r.length >= limit) notes.push({ kind: "limit", label, limit });
      return r;
    } catch (e) {
      console.error("dashboard read", label, e.message);
      notes.push({ kind: "error", label });
      return fallback;
    }
  };

/** Which dashboards (lenses) this person may open, best default first. */
export function lensesFor(staff) {
  const L = [];
  const gv = visibleDivisions(staff, "reports:view_group");
  if (can(staff, "reports:view_group") && gv === null) L.push({ id: "group", label: "Group overview" });
  if (can(staff, "payments:view") && visibleDivisions(staff, "payments:view") === null)
    L.push({ id: "finance", label: "Collections" });
  const dv = visibleDivisions(staff, "reports:view_division");
  const allowed = dv === null ? divisions.map((d) => d.slug) : dv.filter((d) => divisions.some((x) => x.slug === d));
  allowed.forEach((slug) =>
    L.push({ id: `division:${slug}`, label: divisions.find((d) => d.slug === slug).name.replace("Zulhaco ", "") })
  );
  if (can(staff, "requests:edit")) L.push({ id: "queue", label: "My queue" });
  if (can(staff, "system:view")) L.push({ id: "system", label: "System" });
  if (!isSystemAccount(staff)) L.push({ id: "mywork", label: "My work" });
  return L;
}

const WANT = {
  group: ["requests", "orders", "quotes", "payments", "donations", "filings"],
  finance: ["orders", "payments", "quotes", "donations"],
  queue: ["requests"],
  mywork: ["mine", "tasks"],
  system: ["sys"],
};
const wantsFor = (lens) =>
  !lens
    ? Object.values(WANT).flat()
    : lens.startsWith("division:")
      ? ["requests", "orders", "quotes", ...(lens.endsWith(":aid") ? ["donations"] : [])]
      : WANT[lens] || [];

/** The data a dashboard needs, and nothing more: each lens loads only its own pieces (every read costs money and time). */
export async function loadDashData(staff, lens) {
  const want = new Set(wantsFor(lens)),
    has = (x) => want.has(x),
    settings = await getSettings();
  const notes = [],
    read = watched(notes);
  const visQ = visibleDivisions(staff, "requests:view");
  // Quotes: whoever works the requests, plus approvers (executives approve without seeing the request queue).
  const visA = can(staff, "quotes:approve_executive") ? null : visibleDivisions(staff, "quotes:approve");
  const visQuotes = visQ === null || visA === null ? null : [...new Set([...visQ, ...visA])];
  const visP = visibleDivisions(staff, "payments:view");
  const mine = has("mine");
  const [requests, orders] = await Promise.all([
    has("requests")
      ? read("requests", () => listRequests(staff, 300), [], 300)
      : mine
        ? safe(async () =>
            (await db().collection("requests").where("assignedTo", "==", staff.uid).limit(100).get()).docs.map(snap)
          )
        : [],
    has("orders")
      ? read("orders", () => listOrders(staff, 300), [], 300)
      : mine
        ? safe(async () =>
            (await db().collection("orders").where("assignedTo", "==", staff.uid).limit(100).get()).docs.map(snap)
          )
        : [],
  ]);
  const quotes = has("quotes")
    ? (
        await read(
          "quotes",
          async () => (await db().collection("quotes").orderBy("createdAt", "desc").limit(300).get()).docs.map(snap),
          [],
          300
        )
      ).filter((q) => inDiv(visQuotes, q.division))
    : [];
  const payments =
    has("payments") && can(staff, "payments:view")
      ? await read(
          "payments",
          async () => (await db().collection("payments").orderBy("at", "desc").limit(300).get()).docs.map(snap),
          [],
          300
        )
      : [];
  const donations =
    has("donations") && can(staff, "donations:view")
      ? await read(
          "donations",
          async () => (await db().collection("donations").orderBy("createdAt", "desc").limit(300).get()).docs.map(snap),
          [],
          300
        )
      : [];
  const orderDivision = Object.fromEntries(orders.map((o) => [o.id, o.division]));
  const sys =
    has("sys") && can(staff, "system:view")
      ? await safe(async () => {
          const [health, pending, notes, act] = await Promise.all([
            db().collection("system").doc("health").get(),
            db().collection("files").where("status", "==", "pending").limit(100).get(),
            db().collection("notifications").orderBy("at", "desc").limit(100).get(),
            db().collection("activity").orderBy("at", "desc").limit(25).get(),
          ]);
          return {
            health: health.exists ? snap(health) : {},
            pendingFiles: pending.size,
            notifications: notes.docs.map(snap),
            activity: act.docs.map(snap),
          };
        }, null)
      : null;
  const myTasks =
    has("tasks") && settings.modules?.tasks !== false && can(staff, "tasks:view_own")
      ? await safe(async () =>
          (await db().collection("tasks").where("assignedTo", "==", staff.uid).limit(100).get()).docs.map(snap)
        )
      : [];
  const filings =
    has("filings") && can(staff, "governance:filings")
      ? await safe(async () =>
          (await db().collection("filings").where("status", "==", "open").limit(100).get()).docs.map(snap)
        )
      : [];
  // Unpaid invoices straight from the ledger (account 1100), so the figure stays right however many orders there are.
  let unpaidInvoices = null;
  if ((has("payments") || has("orders")) && (can(staff, "finance:ledger_view") || can(staff, "payments:view"))) {
    const visL = visibleDivisions(staff, can(staff, "finance:ledger_view") ? "finance:ledger_view" : "payments:view");
    const rows = await read("ledger", () => loadBalances(), null);
    if (rows)
      unpaidInvoices =
        rows
          .filter((r) => r.account === "1100" && (!visL || visL.includes(r.division)))
          .reduce((t, r) => t + (r.debit || 0) - (r.credit || 0), 0) / 100;
  }
  // What this person may open or see, so a dashboard never shows a false zero or links to a page that refuses them.
  const div = lens?.startsWith("division:") ? lens.split(":")[1] : null;
  const may = {
    orders: can(staff, "orders:view", div),
    payments: can(staff, "payments:view", div),
    donations: can(staff, "donations:view"),
    invoices: can(staff, "invoices:view", div),
    finance: can(staff, "finance:reports_view") || can(staff, "finance:ledger_view"),
  };
  return {
    settings,
    notes,
    may,
    unpaidInvoices,
    myTasks,
    filings,
    requests,
    orders,
    quotes,
    payments: payments.filter((p) => {
      const d = p.division || orderDivision[p.orderId];
      return !visP || (!!d && inDiv(visP, d));
    }),
    donations,
    orderDivision,
    sys,
  };
}

/** What one division achieved in one month: requests, orders, revenue received, response time and quote acceptance. */
export async function divisionMonthStats(division, month) {
  const { monthActuals } = await import("./core/metrics.js");
  const [requests, orders, quotes] = await Promise.all([
    safe(async () =>
      (await db().collection("requests").where("division", "==", division).limit(2000).get()).docs.map(snap)
    ),
    safe(async () =>
      (await db().collection("orders").where("division", "==", division).limit(2000).get()).docs.map(snap)
    ),
    safe(async () =>
      (await db().collection("quotes").where("division", "==", division).limit(2000).get()).docs.map(snap)
    ),
  ]);
  const ids = new Set(orders.map((o) => o.id));
  const payments = (
    await safe(async () => (await db().collection("payments").orderBy("at", "desc").limit(3000).get()).docs.map(snap))
  ).filter((p) => ids.has(p.orderId));
  return monthActuals({ requests, orders, payments, quotes, division, month });
}
