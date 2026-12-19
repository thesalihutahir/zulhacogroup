import { requireStaff } from "@/lib/session";
import { redirect } from "next/navigation";
import { can } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { divisions } from "@/lib/content";
import SettingsForm from "@/components/admin/SettingsForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };
export default async function Settings() {
  const me = await requireStaff(null);
  const allow = { tech: can(me, "settings:edit"), biz: can(me, "settings:business") };
  if (!allow.tech && !allow.biz) redirect("/admin?denied=1");
  const s = await getSettings();
  return (
    <div className="space-y-4">
      <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Settings</h1>
      <SettingsForm allow={allow} settings={s} divisions={divisions.map((d) => ({ slug: d.slug, name: d.name }))} />
    </div>
  );
}
