import { json, bad, staffGuard } from "@/lib/api";
import { can } from "@/lib/rbac";
import { loadJobs } from "@/lib/jobs-page";
import { jobChips } from "@/lib/core/jobs-list.js";
import { leadRow } from "@/lib/core/app-shape.js";

export const dynamic = "force-dynamic";

/** The Jobs list for the Android app: the same rows and chips as /admin/jobs. */
export async function GET() {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  if (!can(g.staff, "requests:view") && !can(g.staff, "orders:view")) return bad("You cannot see jobs", 403);
  const d = await loadJobs(g.staff);
  return json({ ...d, leads: d.leads.map(leadRow), chips: jobChips(d.rows) });
}
