import { json, staffGuard } from "@/lib/api";
import { loadSecurity } from "@/lib/me-page";

export const dynamic = "force-dynamic";

/** Security page state for the app. Changes go to POST /api/admin/security, as on the website. */
export async function GET() {
  const g = await staffGuard(null, null, { allowEnroll: true });
  if (g.error) return g.error;
  return json(await loadSecurity(g.staff));
}
