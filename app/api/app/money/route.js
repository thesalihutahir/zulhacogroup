import { json, bad, staffGuard } from "@/lib/api";
import { loadMoneyPage } from "@/lib/money-page";

export const dynamic = "force-dynamic";

/** Money and "Where the money is" for the app, the same as /admin/money. */
export async function GET() {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const d = await loadMoneyPage(g.staff);
  return d ? json(d) : bad("You cannot see money", 403);
}
