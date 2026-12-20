import { json, bad, staffGuard } from "@/lib/api";
import { loadTargets } from "@/lib/targets-page";

export const dynamic = "force-dynamic";

/** Targets for the app: the same cards as the website page. ?month=YYYY-MM */
export async function GET(req) {
  const g = await staffGuard("reports:view_division");
  if (g.error) return g.error;
  const d = await loadTargets(g.staff, new URL(req.url).searchParams.get("month"));
  if (!d) return bad("Targets are switched off.", 404);
  return json(d);
}
