import { json, bad, staffGuard } from "@/lib/api";
import { loadLeave } from "@/lib/people-page";

export const dynamic = "force-dynamic";

/** Leave for the app (the same as the website page) plus today's date for the date pickers. */
export async function GET() {
  const g = await staffGuard();
  if (g.error) return g.error;
  const v = await loadLeave(g.staff);
  if (v.off) return bad("This module is switched off.", 404);
  return json({ ...v, today: new Date().toISOString().slice(0, 10) });
}
