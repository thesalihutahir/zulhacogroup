import { json, bad, staffGuard } from "@/lib/api";
import { loadReports } from "@/lib/reports-page";

export const dynamic = "force-dynamic";

/** Monthly reports list for the app, as the website shows it. */
export async function GET() {
  const g = await staffGuard("reports:view_division");
  if (g.error) return g.error;
  const sections = await loadReports(g.staff);
  if (!sections) return bad("Reports are switched off.", 404);
  return json({ sections });
}
