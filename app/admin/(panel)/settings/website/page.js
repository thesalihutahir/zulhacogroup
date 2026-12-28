import SettingsList from "@/components/admin/settings/SettingsList";

export const metadata = { title: "Website" };
export default function Page() {
  return <SettingsList href="/admin/settings/website" />;
}
