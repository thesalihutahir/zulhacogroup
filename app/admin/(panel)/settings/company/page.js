import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadSettings } from "@/lib/access-page";
import PageHead from "@/components/shell/PageHead";
import CompanyDetails from "@/components/admin/settings/CompanyDetails";

export const dynamic = "force-dynamic";
export const metadata = { title: "Company details" };

export default async function Page() {
  const v = await loadSettings(await requireStaff(null));
  if (v.denied) redirect("/admin?denied=1");
  return (
    <div>
      <PageHead title="Company details" />
      <CompanyDetails settings={v.settings} />
    </div>
  );
}
