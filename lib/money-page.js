import "server-only";
import { db, snap } from "@/lib/firebase-admin";
import { can, visibleDivisions } from "@/lib/rbac";
import { loadBalances } from "@/lib/ledger";
import { fromMinor } from "@/lib/core/ledger.js";
import { CASH_ACCOUNTS, lowMoney } from "@/lib/core/finance-overview.js";
import { fmtWhen, naira } from "@/lib/format";
import { loadIncome } from "@/lib/income-page";
import { loadOwed } from "@/lib/invoices-page";
import { transfersOnTheirWay } from "@/lib/transfers";
import { movingRow, moneyRow, byDay, findRows } from "@/lib/core/money-view.js";
import { canPrepare } from "@/lib/core/transfers.js";
import { getSettings } from "@/lib/settings";
import { isSystemAccount } from "@/lib/core/roles.js";
import { navItemsFor } from "@/lib/nav";
import { loadNeeds } from "@/lib/needs";

/** Where the company's money is kept. The figures come from the books; `tab` is where each one is checked. */
const PLACES = {
  1000: {
    name: "Moniepoint",
    sub: "Zulhaco Prints account",
    icon: "bank",
    href: "/admin/money/account/1000",
    cap: "finance:ledger_view",
  },
  1010: {
    name: "Jaiz Bank",
    icon: "bank",
    href: "/admin/money/account/1010",
    cap: "finance:ledger_view",
  },
  1020: { name: "Paystack", icon: "card", href: "/admin/finance/payments", cap: "payments:view" },
  1050: { name: "Cash box", icon: "coins", href: "/admin/money/cash", cap: "finance:cash" },
};

/** The company's total money is for people who see the whole company's books, not one division's. */
export const seesTotals = (staff) =>
  ["finance:ledger_view", "finance:reports_view"].some((c) => can(staff, c) && visibleDivisions(staff, c) === null);

/** Our books' balance of one account, in naira. */
export async function bookedIn(account) {
  const rows = await loadBalances();
  return fromMinor(rows.filter((r) => r.account === account).reduce((s, r) => s + (r.debit || 0) - (r.credit || 0), 0));
}
const matched = async () =>
  (
    await db()
      .collection("bankRecs")
      .limit(400)
      .get()
      .catch(() => ({ docs: [] }))
  ).docs.map((d) => ({ account: d.id.slice(0, 4), at: d.data().at || 0 }));
/** When every line of a month's statement last found its pair. */
function matchedNote(recs, account) {
  const at = Math.max(0, ...recs.filter((r) => r.account === account).map((r) => r.at));
  return at ? `Matched to the bank ${fmtWhen(at).split(",")[0]}` : "Not matched to the bank yet";
}

/** Total money and each account, from the books. null when this person may not see it. */
export async function loadTotals(staff) {
  if (!seesTotals(staff)) return null;
  const [settings, rows, recs, counts] = await Promise.all([
    getSettings(),
    loadBalances(),
    matched(),
    db().collection("cashCounts").orderBy("at", "desc").limit(1).get(),
  ]);
  const kobo = Object.fromEntries(CASH_ACCOUNTS.map((a) => [a, 0]));
  for (const r of rows) if (r.account in kobo) kobo[r.account] += (r.debit || 0) - (r.credit || 0);
  const count = counts.docs[0]?.data();
  const places = CASH_ACCOUNTS.map((a) => {
    const p = PLACES[a];
    return {
      id: a,
      name: p.name,
      icon: p.icon,
      amount: fromMinor(kobo[a]),
      href: can(staff, p.cap) ? p.href : null,
      note:
        p.icon === "bank"
          ? matchedNote(recs, a)
          : a === "1050"
            ? count
              ? `Counted ${fmtWhen(count.at).split(",")[0]}`
              : "Not counted yet"
            : "From our books",
    };
  });
  const total = fromMinor(Object.values(kobo).reduce((s, v) => s + v, 0));
  return { total, low: lowMoney(total, settings.lowMoneyBelow), places };
}

const LATEST = 300;
/** The newest journals this person may see, as money rows. */
async function moneyRows(staff, { account = null, limit = LATEST } = {}) {
  const vis = visibleDivisions(staff, "finance:ledger_view");
  const s = await db().collection("journals").orderBy("date", "desc").limit(limit).get();
  const rows = s.docs
    .map(snap)
    .filter((j) => !vis || (j.lines || []).some((l) => vis.includes(l.division)))
    .map((j) => moneyRow(j, account))
    .filter(Boolean);
  return { rows, more: s.size >= limit };
}

/** The latest money in or out, newest first. */
export async function loadMovements(staff, limit = 8) {
  if (!seesTotals(staff)) return [];
  const { rows } = await moneyRows(staff, { limit: 80 });
  return rows
    .filter((r) => r.kind !== "move")
    .slice(0, limit)
    .map((r) => ({
      id: r.id,
      memo: r.name,
      when: r.when,
      account: r.account,
      amount: r.amount,
      status: r.status,
      tone: r.tone,
    }));
}

/** Transactions: every payment in and out of any account, by day. null when this person may not see them. */
export async function loadTransactions(staff) {
  if (!can(staff, "finance:ledger_view")) return null;
  const [{ rows, more }, moving] = await Promise.all([
    moneyRows(staff),
    seesTotals(staff) ? transfersOnTheirWay() : [],
  ]);
  // Sent, but not in our books until the bank confirms it.
  const all = [...moving.map(movingRow), ...rows].sort((a, b) => b.ms - a.ms);
  return { days: byDay(all), more, canPost: can(staff, "finance:journals_post") };
}
/** The same rows as one list, for a paper: `kind` is in, out or move; `q` is what was typed in the search box. */
export async function transactionRows(staff, { kind = "", q = "" } = {}) {
  const d = await loadTransactions(staff);
  if (!d) return null;
  return findRows(
    d.days.flatMap((x) => x.rows),
    { kind, q }
  );
}
/** ...and for a spreadsheet. */
export async function transactionsCsv(staff, asked) {
  const rows = await transactionRows(staff, asked);
  if (!rows) return null;
  return [
    ["Date", "Who or what", "Account", "Reference", "Status", "Amount"],
    ...rows.map((r) => [
      new Date(r.ms + 3600000).toISOString().slice(0, 16).replace("T", " "),
      r.name,
      r.account,
      r.ref,
      r.status,
      r.kind === "move" ? Math.abs(r.amount) : r.amount,
    ]),
  ];
}

/** One bank account: its balance in our books and what went through it. null: not a bank, or not for this person. */
export async function loadAccount(staff, account) {
  if (PLACES[account]?.icon !== "bank" || !seesTotals(staff) || !can(staff, "finance:ledger_view")) return null;
  const [balance, recs, { rows, more }] = await Promise.all([
    bookedIn(account),
    matched(),
    moneyRows(staff, { account }),
  ]);
  return {
    id: account,
    name: PLACES[account].name,
    sub: PLACES[account].sub,
    balance,
    note: matchedNote(recs, account),
    match: can(staff, "finance:reconcile") ? `/admin/finance/match?bank=${account}` : null,
    rows: rows.slice(0, 60),
    more: more || rows.length > 60,
  };
}

const many = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;
// What is waiting on each page, shown on its row.
const WAITS = {
  "/admin/finance": ["expense"],
  "/admin/finance/expenses": ["expense"],
  "/admin/payroll": ["payroll"],
  "/admin/finance/match": ["bank"],
  "/admin/finance/records": ["cash"],
  "/admin/finance/payments": ["transfer", "issue", "refund"],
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
  const has = (href) => pages.some((p) => p.href === href);
  const [totals, moves, needs, income, owed] = await Promise.all([
    loadTotals(staff),
    loadMovements(staff),
    loadNeeds(staff),
    has("/admin/finance") ? loadIncome(staff) : null,
    has("/admin/finance/invoices") ? loadOwed(staff) : null,
  ]);
  // What each page says right now, under its name.
  const now = {
    "/admin/finance": income && `${income.periods[0].label}, ${naira(income.left).replace("₦-", "−₦")} left over`,
    "/admin/finance/invoices":
      owed && (owed.rows.length ? `${many(owed.rows.length, "customer")}, ${naira(owed.total)}` : "Nobody owes us"),
  };
  return {
    totals,
    moves,
    canSend: canPrepare(staff) && pages.some((p) => p.href === "/admin/finance/payments"),
    canSpend: settings.modules?.expenses !== false && can(staff, "finance:expenses_submit"),
    pages: pages.map((p) => {
      const w = needs.find((n) => WAITS[p.href]?.includes(n.kind));
      return { href: p.href, icon: p.icon, label: p.label, sub: w?.title || now[p.href] || p.sub, waiting: w?.n || 0 };
    }),
  };
}
