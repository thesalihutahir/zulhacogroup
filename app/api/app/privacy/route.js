import { json, bad, staffGuard } from "@/lib/api";
import { loadPrivacy } from "@/lib/aid-page";
import { fmtDate } from "@/lib/format";

export const dynamic = "force-dynamic";

/** Customers' privacy requests for the app, with "Asked" dates. Export and erase go to POST /api/admin/privacy. */
export async function GET() {
  const g = await staffGuard("customers:privacy");
  if (g.error) return g.error;
  const v = await loadPrivacy(g.staff);
  if (v.denied) return bad("You do not have permission for this action", 403);
  return json({ requests: v.requests.map((r) => ({ ...r, asked: fmtDate(r.createdMs) })) });
}
