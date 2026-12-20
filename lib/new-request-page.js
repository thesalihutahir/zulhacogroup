import { visibleDivisions } from "@/lib/rbac";
import { divisions, getServices } from "@/lib/content";
import { db, firebaseReady } from "@/lib/firebase-admin";

/** Data for the New request form (website page and /api/app/requests/new). `leadId` pre-fills from a call-back. */
export async function loadNewRequest(staff, leadId = "") {
  const vis = visibleDivisions(staff, "requests:create");
  const allowed = divisions.filter((d) => !vis || vis.includes(d.slug)).map((d) => ({ slug: d.slug, name: d.name }));
  const ld =
    /^[A-Za-z0-9_-]{1,64}$/.test(leadId) && firebaseReady() ? await db().collection("leads").doc(leadId).get() : null;
  const lead = ld?.exists
    ? { id: ld.id, name: ld.data().name, phone: ld.data().phone, need: ld.data().need, division: ld.data().division }
    : null;
  const services = (await getServices()).map((s) => ({ slug: s.slug, title: s.title, division: s.division }));
  return { divisions: allowed, services, lead };
}
