import { requireStaff } from "@/lib/session";
import { loadMyProfile } from "@/lib/me-page";
import MyProfile from "@/components/admin/people/MyProfile";
import AlertSettings from "@/components/AlertSettings";

export const dynamic = "force-dynamic";
export const metadata = { title: "My profile" };
export default async function Me() {
  const { me, profile, managerName } = await loadMyProfile(await requireStaff());
  return (
    <div className="space-y-5">
      <h1 className="!text-[1.25rem] !font-semibold !tracking-[-0.02em]">My profile</h1>
      <MyProfile me={me} profile={profile} managerName={managerName} />
      <AlertSettings admin />
    </div>
  );
}
