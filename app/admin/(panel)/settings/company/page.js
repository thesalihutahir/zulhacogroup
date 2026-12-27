import { requireStaff } from "@/lib/session";
import { redirect } from "next/navigation";
import { loadSettings } from "@/lib/access-page";
import SettingsForm from "@/components/admin/SettingsForm";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };
export default async function Settings() {
  const me = await requireStaff(null);
  const v = await loadSettings(me);
  if (v.denied) redirect("/admin?denied=1");
  return (
    <div className="space-y-4">
      <PageHead title="Company details" sub="Name, address, bank accounts, prices and documents." />
      <SettingsForm allow={v.allow} settings={v.settings} divisions={v.divisions} />
    </div>
  );
}
