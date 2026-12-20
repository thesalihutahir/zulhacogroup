import { json, staffGuard } from "@/lib/api";
import { loadLeads } from "@/lib/leads";
import { leadRow } from "@/lib/core/app-shape.js";

export const dynamic = "force-dynamic";

/** Website call-back requests waiting for a call (turned into requests with POST /api/admin/requests/new + leadId). */
export async function GET() {
  const g = await staffGuard("requests:create");
  if (g.error) return g.error;
  return json({ items: (await loadLeads(g.staff)).map(leadRow) });
}
