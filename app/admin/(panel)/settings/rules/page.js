import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadSettings } from "@/lib/access-page";
import PageHead from "@/components/shell/PageHead";
import RuleSettings from "@/components/admin/settings/RuleSettings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rules and limits" };

export default async function Page() {
  const v = await loadSettings(await requireStaff(null));
  if (v.denied) redirect("/admin?denied=1");
  return (
    <div>
      <PageHead title="Rules and limits" />
      <RuleSettings settings={v.settings} allow={v.allow} />
    </div>
  );
}
