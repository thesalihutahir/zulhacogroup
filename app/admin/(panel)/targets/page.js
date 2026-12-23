import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadTargets } from "@/lib/targets-page";
import TargetsView from "@/components/admin/TargetsView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Targets" };
export default async function Targets({ searchParams }) {
  const staff = await requireStaff("reports:view_division");
  const d = await loadTargets(staff, (await searchParams)?.month);
  if (!d) redirect("/admin");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">Targets</h1>
        <p className="text-muted">Monthly goals for each division, against what was actually achieved.</p>
      </div>
      <TargetsView cards={d.cards} month={d.month} months={d.months} canManage={d.canManage} />
    </div>
  );
}
