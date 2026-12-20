import { json, staffGuard } from "@/lib/api";
import { loadMyProfile } from "@/lib/me-page";

export const dynamic = "force-dynamic";

/** My profile for the app: the same card, employment details and contact details as the website page. */
export async function GET() {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  return json(await loadMyProfile(g.staff));
}
