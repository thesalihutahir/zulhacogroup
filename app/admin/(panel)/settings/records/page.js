import SettingsList from "@/components/admin/settings/SettingsList";

export const metadata = { title: "Records" };
export default function Page() {
  return <SettingsList href="/admin/settings/records" />;
}
