import { json, bad, staffGuard } from "@/lib/api";
import { loadUsers } from "@/lib/access-page";

export const dynamic = "force-dynamic";

/** The users page's data for the app. */
export async function GET() {
  const g = await staffGuard("users:view");
  if (g.error) return g.error;
  const v = await loadUsers(g.staff);
  if (v.denied) return bad("You do not have permission for this action", 403);
  return json(v);
}
