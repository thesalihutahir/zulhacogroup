import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadMyPay } from "@/lib/me-page";
import MyPay from "@/components/admin/payroll/MyPay";

export const dynamic = "force-dynamic";
export const metadata = { title: "My pay" };
export default async function MyPayPage() {
  const me = await requireStaff();
  const slips = await loadMyPay(me);
  if (!slips) redirect("/admin");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">My pay</h1>
        <p className="text-muted">
          Your payslips and payment history. Only you and authorised payroll staff can see this.
        </p>
      </div>
      <MyPay slips={slips} name={me.name || "staff"} />
    </div>
  );
}
