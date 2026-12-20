import { json, bad, staffGuard } from "@/lib/api";
import { loadApprovals } from "@/lib/approvals-page";

export const dynamic = "force-dynamic";

/** Approvals for the app: the same quotes, text and rights as the website page. Approve with POST /api/admin/quotes. */
export async function GET() {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const rows = await loadApprovals(g.staff);
  if (!rows) return bad("You do not approve quotes", 403);
  return json({ items: rows });
}
