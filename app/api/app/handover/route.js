import { json, bad, staffGuard } from "@/lib/api";
import { loadHandOver, mayHandOver } from "@/lib/jobs-page";
import { NO_CODE_REASONS } from "@/lib/core/counter.js";

export const dynamic = "force-dynamic";

/** What the app's Hand over screen needs, the same as /admin/scan. Codes are looked up by /api/admin/handover. */
export async function GET() {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  if (!mayHandOver(g.staff)) return bad("You cannot hand jobs over", 403);
  return json({ ...(await loadHandOver(g.staff)), reasons: NO_CODE_REASONS });
}
