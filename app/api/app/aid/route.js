import { json, bad, staffGuard } from "@/lib/api";
import { loadAid } from "@/lib/aid-page";
import { fmtDate } from "@/lib/format";

export const dynamic = "force-dynamic";

/** Aid funds for the app (the same as the website page), with each donor's latest gift as a date. */
export async function GET() {
  const g = await staffGuard("donations:view");
  if (g.error) return g.error;
  const v = await loadAid(g.staff);
  if (v.denied) return bad("You do not have permission for this action", 403);
  return json({ ...v, donors: v.donors.map((d) => ({ ...d, latest: fmtDate(d.last).split(",")[0] })) });
}
