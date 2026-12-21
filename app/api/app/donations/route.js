import { json, bad, staffGuard } from "@/lib/api";
import { loadDonations } from "@/lib/aid-page";
import { fmtDate } from "@/lib/format";

export const dynamic = "force-dynamic";

/** The latest donations for the app: only what the website table shows, with the date written out. */
export async function GET() {
  const g = await staffGuard("donations:view");
  if (g.error) return g.error;
  const v = await loadDonations(g.staff);
  if (v.denied) return bad("You do not have permission for this action", 403);
  return json({
    total: v.total,
    rows: v.rows.map((r) => ({
      id: r.id,
      when: fmtDate(r.createdAt),
      reference: r.reference || "",
      donor: r.anonymous ? "Anonymous" : r.name || r.email || "",
      amount: r.amount,
      status: r.status,
    })),
  });
}
