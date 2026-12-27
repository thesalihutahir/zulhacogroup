import { loadPrivacy } from "@/lib/aid-page";
import { requireStaff } from "@/lib/session";
import PrivacyView from "@/components/admin/PrivacyView";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "Privacy and data" };
export default async function Privacy() {
  const staff = await requireStaff("customers:privacy");
  const { requests: rows } = await loadPrivacy(staff);
  return (
    <div className="space-y-5">
      <PageHead title="Privacy requests" sub="Customers asking to see or erase their data." />
      <PrivacyView requests={rows} />
    </div>
  );
}
