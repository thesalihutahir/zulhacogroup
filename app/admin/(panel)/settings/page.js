import { requireStaff } from "@/lib/session";
import { redirect } from "next/navigation";
import { loadSettings } from "@/lib/access-page";
import SettingsForm from "@/components/admin/SettingsForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };
export default async function Settings() {
  const me = await requireStaff(null);
  const v = await loadSettings(me);
  if (v.denied) redirect("/admin?denied=1");
  return (
    <div className="space-y-4">
      <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">Settings</h1>
      <SettingsForm allow={v.allow} settings={v.settings} divisions={v.divisions} />
    </div>
  );
}
