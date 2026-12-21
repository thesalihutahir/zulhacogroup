import { json, bad, staffGuard } from "@/lib/api";
import { loadActivity, activityForApp } from "@/lib/activity-page";

export const dynamic = "force-dynamic";

/** The activity log for the app: the website's rows with times and details written out. */
export async function GET() {
  const g = await staffGuard("activity:view");
  if (g.error) return g.error;
  const v = await loadActivity(g.staff);
  if (v.denied) return bad("You do not have permission for this action", 403);
  return json({ rows: v.rows.map(activityForApp) });
}
