import { loadPrivacy } from "@/lib/aid-page";
import { requireStaff } from "@/lib/session";
import PrivacyView from "@/components/admin/PrivacyView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Privacy and data" };
export default async function Privacy() {
  const staff = await requireStaff("customers:privacy");
  const { requests: rows } = await loadPrivacy(staff);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">
          Privacy and data
        </h1>
        <p className="text-muted">Handle customers’ requests to see or erase their personal data.</p>
      </div>
      <PrivacyView requests={rows} />
    </div>
  );
}
