import { json, bad, staffGuard } from "@/lib/api";
import { loadRecords } from "@/lib/records-page";
import { EXPENSE_CATEGORIES } from "@/lib/constants";
import { BANK_ACCOUNTS, bankPostAccounts } from "@/lib/core/ledger.js";

const bankExtra = () => ({
  bankAccounts: BANK_ACCOUNTS,
  postAccounts: bankPostAccounts(),
});

export const dynamic = "force-dynamic";

/** Company records for the app: ?tab=assets|loans|bills|owners|cash|bank|count (&month=&bank= for bank). */
export async function GET(req) {
  const g = await staffGuard();
  if (g.error) return g.error;
  const q = Object.fromEntries(new URL(req.url).searchParams);
  const v = await loadRecords(g.staff, q);
  if (v.denied) return bad("You do not have access to this.", 403);
  if (v.off) return bad("This module is switched off.", 404);
  return json({ ...v, categories: EXPENSE_CATEGORIES, ...(v.tab === "bank" ? bankExtra() : {}) });
}
