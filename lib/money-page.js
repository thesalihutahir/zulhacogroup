import "server-only";
import { db, snap } from "@/lib/firebase-admin";
import { can, visibleDivisions } from "@/lib/rbac";
import { loadBalances } from "@/lib/ledger";
import { fromMinor } from "@/lib/core/ledger.js";
import { CASH_ACCOUNTS } from "@/lib/core/finance-overview.js";
import { monthLabel } from "@/lib/kpis";
import { fmtWhen } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { isSystemAccount } from "@/lib/core/roles.js";
import { navItemsFor } from "@/lib/nav";
import { loadNeeds } from "@/lib/needs";

/** Where the company's money is kept. The figures come from the books; `tab` is where each one is checked. */
const PLACES = {
  1000: {
    name: "Moniepoint",
    icon: "bank",
    href: "/admin/finance/records?tab=bank&bank=1000",
    cap: "finance:reconcile",
  },
  1010: {
    name: "Jaiz Bank",
    icon: "bank",
    href: "/admin/finance/records?tab=bank&bank=1010",
    cap: "finance:reconcile",
  },
  1020: { name: "Paystack", icon: "card", href: "/admin/finance/payments", cap: "payments:view" },
  1050: { name: "Cash box", icon: "coins", href: "/admin/finance/records?tab=cash", cap: "finance:cash" },
};

/** The company's total money is for people who see the whole company's books, not one division's. */
export const seesTotals = (staff) =>
  ["finance:ledger_view", "finance:reports_view"].some((c) => can(staff, c) && visibleDivisions(staff, c) === null);

/** Total money and each account, from the books. null when this person may not see it. */
export async function loadTotals(staff) {
  if (!seesTotals(staff)) return null;
  const [rows, recs] = await Promise.all([
    loadBalances(),
    db()
      .collection("bankRecs")
      .limit(400)
      .get()
      .then((s) => s.docs.map((d) => d.id))
      .catch(() => []),
  ]);
  const kobo = Object.fromEntries(CASH_ACCOUNTS.map((a) => [a, 0]));
  for (const r of rows) if (r.account in kobo) kobo[r.account] += (r.debit || 0) - (r.credit || 0);
  const places = CASH_ACCOUNTS.map((a) => {
    const p = PLACES[a],
      last = recs
        .filter((id) => id.startsWith(`${a}_`))
        .sort()
        .pop();
    return {
      id: a,
      name: p.name,
      icon: p.icon,
      amount: fromMinor(kobo[a]),
      href: can(staff, p.cap) ? p.href : null,
      note:
        p.icon === "bank"
          ? last
            ? `Matched with the bank for ${monthLabel(last.slice(a.length + 1))}`
            : "Not matched with the bank yet"
          : "From our books",
    };
  });
  return { total: fromMinor(Object.values(kobo).reduce((s, v) => s + v, 0)), places };
}

/** The latest movements in or out of any account, newest first. */
export async function loadMovements(staff, limit = 8) {
  if (!seesTotals(staff)) return [];
  const s = await db().collection("journals").orderBy("date", "desc").limit(80).get();
  const out = [];
  for (const j of s.docs.map(snap)) {
    const cash = (j.lines || []).filter((l) => CASH_ACCOUNTS.includes(l.account)),
      net = cash.reduce((t, l) => t + (l.debit || 0) - (l.credit || 0), 0);
    if (!net) continue; // moved between our own accounts, or never touched money
    const main = cash.reduce((a, b) => ((b.debit || 0) + (b.credit || 0) > (a.debit || 0) + (a.credit || 0) ? b : a));
    const undone = j.reversed || j.source?.type === "reversal";
    out.push({
      id: j.id,
      memo: j.memo || "No description",
      source: j.source || {},
      when: fmtWhen(j.date?.toMillis ? j.date.toMillis() : j.date),
      account: PLACES[main.account]?.name || "",
      amount: fromMinor(net),
      status: undone ? "Corrected" : net > 0 ? "Received" : "Paid",
      tone: undone ? "info" : "success",
    });
    if (out.length === limit) break;
  }
  return Promise.all(out.map(named));
}
/** A customer's payment shows their name; everything else keeps the description from the books. */
async function named({ source, ...row }) {
  if (source.type !== "payment") return row;
  try {
    const pay = await db().collection("payments").doc(source.id).get();
    const o = pay.exists && pay.data().orderId ? await db().collection("orders").doc(pay.data().orderId).get() : null;
    return { ...row, memo: o?.exists ? o.data().customer?.name || row.memo : row.memo };
  } catch {
    return row;
  }
}

// What is waiting on each page, shown on its row.
const WAITS = {
  "/admin/finance/expenses": ["expense"],
  "/admin/payroll": ["payroll"],
  "/admin/finance/records": ["bank"],
  "/admin/finance/payments": ["issue", "refund"],
  "/admin/approvals": ["price"],
};

/** The Money page for the website and the app: the total, every money page this person may open with what waits on it,
 *  and the latest movements. null when they may open none. */
export async function loadMoneyPage(staff) {
  const settings = await getSettings();
  const pages = navItemsFor(staff, settings.modules, { can, system: isSystemAccount(staff) }).filter(
    (i) => i.section === "money"
  );
  if (!pages.length) return null;
  const [totals, moves, needs] = await Promise.all([loadTotals(staff), loadMovements(staff), loadNeeds(staff)]);
  return {
    totals,
    moves,
    canSpend: pages.some((p) => p.href === "/admin/finance/expenses"),
    pages: pages.map((p) => {
      const w = needs.find((n) => WAITS[p.href]?.includes(n.kind));
      return { href: p.href, icon: p.icon, label: p.label, sub: w?.title || p.sub, waiting: w?.n || 0 };
    }),
  };
}
