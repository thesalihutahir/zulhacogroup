import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { roleLabel } from "@/lib/core/roles.js";
import { fmtISO } from "@/lib/format";
import MyProfile from "@/components/admin/people/MyProfile";
import AlertSettings from "@/components/AlertSettings";
import { photoOf } from "@/lib/core/avatar.js";

export const dynamic = "force-dynamic";
export const metadata = { title: "My profile" };
export default async function Me() {
  const me = await requireStaff();
  const pd = await db().collection("hr_profiles").doc(me.uid).get(),
    p = pd.exists ? snap(pd) : {};
  let managerName = "";
  if (p.managerUid) {
    const m = await db().collection("staff").doc(p.managerUid).get();
    managerName = m.exists ? m.data().name || m.data().email : "";
  }
  const roles = me.protected
    ? ["Super Admin (protected)"]
    : [...new Set((me.assignments || []).map((a) => roleLabel(a.roleId, me.map)))];
  return (
    <div className="space-y-5">
      <h1 className="!text-[1.25rem] !font-semibold !tracking-[-0.02em]">My profile</h1>
      <MyProfile
        me={{
          name: me.name || me.email,
          email: me.email || "",
          title: me.title || "",
          roles,
          photo: photoOf(me),
          uploaded: !!me.photo,
        }}
        profile={{
          phone: p.phone || "",
          emergencyName: p.emergencyName || "",
          emergencyPhone: p.emergencyPhone || "",
          employmentType: p.employmentType || "",
          employmentDateLabel: p.employmentDate ? fmtISO(p.employmentDate) : "",
        }}
        managerName={managerName}
      />
      <AlertSettings admin />
    </div>
  );
}
