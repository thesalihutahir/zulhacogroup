import { redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions } from "@/lib/content";
import { listStaff } from "@/lib/queries";
import { normalizeStaff, roleLabel } from "@/lib/core/roles.js";
import { protectedUid } from "@/lib/roles-store";
import PeopleView from "@/components/admin/people/PeopleView";

export const dynamic = "force-dynamic";
export const metadata = { title: "People" };
export default async function People() {
  const me = await requireStaff("hr:staff_view");
  if (!moduleOn(await getSettings(), "people")) redirect("/admin");
  const vis = visibleDivisions(me, "hr:staff_view"),
    canEdit = can(me, "hr:staff_edit");
  const [staff, profs] = await Promise.all([listStaff(), db().collection("hr_profiles").limit(500).get()]);
  const prof = Object.fromEntries(profs.docs.map((d) => [d.id, snap(d)]));
  const people = staff
    .map((d) => normalizeStaff(d.uid, d, protectedUid()))
    .filter(
      (u) => !vis || (u.assignments || []).some((a) => (a.divisions || []).some((x) => vis.includes(x) || x === "*"))
    )
    .map((u) => {
      const p = prof[u.uid] || {};
      return {
        uid: u.uid,
        name: u.name || "",
        email: u.email || "",
        title: u.title || "",
        photo: u.photo || u.googlePhoto || null,
        active: u.active,
        protected: !!u.protected,
        roles: [...new Set((u.assignments || []).map((a) => roleLabel(a.roleId, me.map)))],
        divisions: [...new Set((u.assignments || []).flatMap((a) => a.divisions || []))],
        profile: {
          phone: p.phone || "",
          employmentDate: p.employmentDate || "",
          employmentType: p.employmentType || "",
          managerUid: p.managerUid || "",
          ...(canEdit
            ? { emergencyName: p.emergencyName || "", emergencyPhone: p.emergencyPhone || "", notes: p.notes || "" }
            : {}),
        },
      };
    });
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">People</h1>
        <p className="text-muted">Your team directory.</p>
      </div>
      <PeopleView
        people={people}
        divisions={divisions.map((d) => ({ slug: d.slug, name: d.name }))}
        canEdit={canEdit}
      />
    </div>
  );
}
