import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadLeave } from "@/lib/people-page";
import LeaveView from "@/components/admin/people/LeaveView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Leave" };
export default async function Leave() {
  const v = await loadLeave(await requireStaff());
  if (v.off) redirect("/admin");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">Leave</h1>
        <p className="text-muted">Request time off and see who is away.</p>
      </div>
      <LeaveView {...v} />
    </div>
  );
}
