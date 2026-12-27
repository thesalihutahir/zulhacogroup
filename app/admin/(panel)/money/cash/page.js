import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadCashBox } from "@/lib/cash";
import PageHead from "@/components/shell/PageHead";
import CashCount from "@/components/admin/finance/CashCount";

export const dynamic = "force-dynamic";
export const metadata = { title: "Count the cash box" };

/** Count the cash (approved 27 Dec 2026): what the books say, what is in the box, and why they differ. */
export default async function CashBox() {
  const staff = await requireStaff();
  const d = await loadCashBox(staff);
  if (!d) redirect("/admin?denied=1");
  return (
    <div>
      <PageHead title="Count the cash box" back={d.checks ? "/admin/money" : "/admin"} />
      <CashCount {...d} />
    </div>
  );
}
