import { requireStaff } from "@/lib/session";
import { loadMyProfile } from "@/lib/me-page";
import MyProfile from "@/components/admin/people/MyProfile";
import AlertSettings from "@/components/AlertSettings";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "My profile" };
export default async function Me() {
  const { me, profile, managerName } = await loadMyProfile(await requireStaff());
  return (
    <div className="space-y-5">
      <PageHead title="My details" />
      <MyProfile me={me} profile={profile} managerName={managerName} />
      <AlertSettings admin />
    </div>
  );
}
