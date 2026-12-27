import { json, bad, staffGuard } from "@/lib/api";
import { loadCashBox } from "@/lib/cash";

export const dynamic = "force-dynamic";

/** Count the cash box, for the app: the same as /admin/money/cash. */
export async function GET() {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const d = await loadCashBox(g.staff);
  return d ? json(d) : bad("You do not handle the cash box", 403);
}
