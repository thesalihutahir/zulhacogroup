import { json, bad, staffGuard } from "@/lib/api";
import { loadPayRun } from "@/lib/payroll-page";

export const dynamic = "force-dynamic";

/** One pay run for the app (the same as the website page). */
export async function GET(_req, { params }) {
  const g = await staffGuard();
  if (g.error) return g.error;
  const v = await loadPayRun(g.staff, (await params).id);
  if (v.off) return bad("This module is switched off.", 404);
  if (v.denied) return bad("You do not have access to this.", 403);
  if (v.missing) return bad("This pay run does not exist.", 404);
  return json(v);
}
