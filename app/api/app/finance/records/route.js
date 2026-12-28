import { json, bad, staffGuard } from "@/lib/api";
import { loadRecords } from "@/lib/records-page";
import { EXPENSE_CATEGORIES } from "@/lib/constants";

export const dynamic = "force-dynamic";

/** Company records for the app: ?tab=assets|loans|bills|owners|cash|count. */
export async function GET(req) {
  const g = await staffGuard();
  if (g.error) return g.error;
  const q = Object.fromEntries(new URL(req.url).searchParams);
  const v = await loadRecords(g.staff, q);
  if (v.denied) return bad("You do not have access to this.", 403);
  if (v.off) return bad("This module is switched off.", 404);
  return json({ ...v, categories: EXPENSE_CATEGORIES });
}
