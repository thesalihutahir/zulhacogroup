import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadMyPay } from "@/lib/me-page";
import MyPay from "@/components/admin/payroll/MyPay";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "My pay" };
export default async function MyPayPage() {
  const me = await requireStaff();
  const slips = await loadMyPay(me);
  if (!slips) redirect("/admin");
  return (
    <div className="space-y-5">
      <PageHead title="My pay" sub="Only you and payroll staff can see this." />
      <MyPay slips={slips} name={me.name || "staff"} />
    </div>
  );
}
