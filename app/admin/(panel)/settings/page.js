import { requireStaff } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { divisions } from "@/lib/content";
import { SettingsForm } from "@/components/AdminForms";

export const metadata = { title: "Settings" };
export default async function Settings() {
  await requireStaff("settings:write");
  const s = await getSettings();
  return (<div className="space-y-4"><h1 className="!text-3xl">Settings</h1><SettingsForm settings={s} divisions={divisions.map((d) => ({ slug: d.slug, name: d.name }))} /></div>);
}
