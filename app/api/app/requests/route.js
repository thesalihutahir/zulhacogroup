import { json, staffGuard } from "@/lib/api";
import { listRequests } from "@/lib/queries";
import { requestRow } from "@/lib/core/app-shape.js";

export const dynamic = "force-dynamic";

/** Requests this person may see, newest first. ?status=new filters. */
export async function GET(req) {
  const g = await staffGuard("requests:view");
  if (g.error) return g.error;
  const status = new URL(req.url).searchParams.get("status");
  const rows = (await listRequests(g.staff, 200)).filter((r) => !status || r.status === status).map(requestRow);
  return json({ items: rows });
}
