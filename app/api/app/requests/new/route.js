import { json, bad, staffGuard } from "@/lib/api";
import { can } from "@/lib/rbac";
import { loadNewRequest } from "@/lib/new-request-page";
import { NEW_REQUEST_SOURCES } from "@/lib/core/requests-list.js";

export const dynamic = "force-dynamic";

/** What the app's New request form needs: divisions this person may record for, services, and the call-back lead. */
export async function GET(req) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  if (!can(g.staff, "requests:create")) return bad("You cannot record requests", 403);
  const lead = new URL(req.url).searchParams.get("lead") || "";
  return json({ ...(await loadNewRequest(g.staff, lead.slice(0, 64))), sources: NEW_REQUEST_SOURCES });
}
