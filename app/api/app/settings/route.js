import { json, bad, staffGuard } from "@/lib/api";
import { loadSettings } from "@/lib/access-page";

export const dynamic = "force-dynamic";

/** The settings page's data for the app. */
export async function GET() {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const v = await loadSettings(g.staff);
  if (v.denied) return bad("You do not have permission for this action", 403);
  return json(v);
}
