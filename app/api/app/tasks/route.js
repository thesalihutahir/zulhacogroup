import { json, bad, staffGuard } from "@/lib/api";
import { db, snap } from "@/lib/firebase-admin";
import { can } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { taskRow } from "@/lib/core/app-shape.js";

export const dynamic = "force-dynamic";

/** The person's own tasks, soonest due first (assigning and team views stay on the web page). */
export async function GET() {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  if (!can(g.staff, "tasks:view_own") || !moduleOn(await getSettings(), "tasks"))
    return bad("Tasks are not available to you", 403);
  const rows = (await db().collection("tasks").where("assignedTo", "==", g.staff.uid).limit(300).get()).docs
    .map(snap)
    .sort((a, b) => String(a.dueDate || "9999").localeCompare(String(b.dueDate || "9999")))
    .map(taskRow);
  return json({ items: rows });
}
