import { json, bad, staffGuard } from "@/lib/api";
import { loadRoles } from "@/lib/access-page";

export const dynamic = "force-dynamic";

/** The roles page's data for the app. */
export async function GET() {
  const g = await staffGuard("roles:manage");
  if (g.error) return g.error;
  const v = await loadRoles(g.staff);
  if (v.denied) return bad("You do not have permission for this action", 403);
  return json(v);
}
