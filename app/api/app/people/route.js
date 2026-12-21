import { json, bad, staffGuard } from "@/lib/api";
import { loadPeople } from "@/lib/people-page";
import { fmtISO } from "@/lib/format";

export const dynamic = "force-dynamic";

/** The team directory for the app (the same as the website page), with employment dates written out. */
export async function GET() {
  const g = await staffGuard("hr:staff_view");
  if (g.error) return g.error;
  const v = await loadPeople(g.staff);
  if (v.denied) return bad("You do not have access to this.", 403);
  if (v.off) return bad("This module is switched off.", 404);
  return json({
    ...v,
    people: v.people.map((p) => ({
      ...p,
      profile: { ...p.profile, employedSince: p.profile.employmentDate ? fmtISO(p.profile.employmentDate) : "" },
    })),
  });
}
