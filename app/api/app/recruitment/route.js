import { json, bad, staffGuard } from "@/lib/api";
import { loadRecruitment } from "@/lib/people-page";
import { fmtDate } from "@/lib/format";

export const dynamic = "force-dynamic";

/** Recruitment for the app (the same as the website page), with application and note dates written out. */
export async function GET() {
  const g = await staffGuard("hr:recruitment");
  if (g.error) return g.error;
  const v = await loadRecruitment(g.staff);
  if (v.denied) return bad("You do not have access to this.", 403);
  if (v.off) return bad("This module is switched off.", 404);
  return json({
    ...v,
    apps: v.apps.map((a) => ({
      ...a,
      applied: a.createdMs ? fmtDate(a.createdMs) : "",
      notes: a.notes.map((n) => ({ ...n, when: n.at ? fmtDate(n.at) : "" })),
    })),
  });
}
