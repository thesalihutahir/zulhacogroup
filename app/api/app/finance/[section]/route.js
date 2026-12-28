import { json, bad, staffGuard } from "@/lib/api";
import { loadPaystack } from "@/lib/paystack-page";
import { loadLedger, loadExpenses, loadAddExpense } from "@/lib/finance-desks";
import { loadMatch } from "@/lib/bank";
import { loadOwed } from "@/lib/invoices-page";
import { loadReports } from "@/lib/money-reports";
import { ACCOUNTS } from "@/lib/core/ledger.js";

export const dynamic = "force-dynamic";

const SECTIONS = {
  payments: ["payments:view", (s) => loadPaystack(s)],
  ledger: [
    "finance:ledger_view",
    async (s) => ({
      ...(await loadLedger(s)),
      accounts: ACCOUNTS.map((a) => ({ value: a.code, label: `${a.code} ${a.name}`, retired: !!a.retired })),
    }),
  ],
  expenses: ["finance:expenses_submit", (s) => loadExpenses(s)],
  "add-expense": ["finance:expenses_submit", (s) => loadAddExpense(s)],
  owed: ["invoices:view", (s) => loadOwed(s)],
  match: ["finance:reconcile", (s, q) => loadMatch(s, q)],
  reports: ["finance:reports_view", (s, q) => loadReports(s, q)],
};

/** One Money screen for the app: the same data as the website page. */
export async function GET(req, { params }) {
  const { section } = await params;
  const x = SECTIONS[section];
  if (!x) return bad("Not found.", 404);
  const g = await staffGuard(x[0]);
  if (g.error) return g.error;
  const v = await x[1](g.staff, Object.fromEntries(new URL(req.url).searchParams));
  if (!v) return bad("This module is switched off.", 404);
  return json(v);
}
