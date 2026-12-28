import { json, bad, staffGuard } from "@/lib/api";
import { loadPaystack } from "@/lib/paystack-page";
import { loadLedger, loadExpenses, loadBudgets } from "@/lib/finance-desks";
import { ACCOUNTS } from "@/lib/core/ledger.js";
import { EXPENSE_CATEGORIES, EXPENSE_STATUS, AID_FUNDS } from "@/lib/constants";

// The lists the website's forms import directly, sent along for the app's forms.
const EXTRA = {
  ledger: () => ({
    accounts: ACCOUNTS.map((a) => ({ value: a.code, label: `${a.code} ${a.name}`, retired: !!a.retired })),
  }),
  expenses: () => ({ categories: EXPENSE_CATEGORIES, statuses: EXPENSE_STATUS, funds: AID_FUNDS }),
  budgets: () => ({ categories: EXPENSE_CATEGORIES }),
};

export const dynamic = "force-dynamic";

const SECTIONS = {
  payments: ["payments:view", (s) => loadPaystack(s)],
  ledger: ["finance:ledger_view", (s) => loadLedger(s)],
  expenses: ["finance:expenses_submit", (s) => loadExpenses(s)],
  budgets: ["finance:budgets_manage", (s, q) => loadBudgets(s, q.get("month"))],
};

/** A Finance desk for the app (payments, ledger, expenses, budgets): the same data as the website page. */
export async function GET(req, { params }) {
  const { section } = await params;
  const x = SECTIONS[section];
  if (!x) return bad("Not found.", 404);
  const g = await staffGuard(x[0]);
  if (g.error) return g.error;
  const v = await x[1](g.staff, new URL(req.url).searchParams);
  if (!v) return bad("This module is switched off.", 404);
  return json({ ...v, ...(EXTRA[section]?.() || {}) });
}
