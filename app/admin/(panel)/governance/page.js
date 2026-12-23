import { requireStaff } from "@/lib/session";
import { loadGovernance } from "@/lib/governance-page";
import GovernanceView from "@/components/admin/governance/GovernanceView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Governance" };
export default async function Governance() {
  const staff = await requireStaff();
  const v = await loadGovernance(staff);
  if (v.denied) {
    const { redirect } = await import("next/navigation");
    redirect("/admin?denied=1");
  }
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">
          Governance
        </h1>
        <p className="text-muted">
          Deadlines, tax, resolutions, minutes, the company registers and documents, in one place.
        </p>
      </div>
      <GovernanceView
        filings={v.filings}
        resolutions={v.resolutions}
        docs={v.docs}
        canFilings={v.canFilings}
        canRes={v.canRes}
        registers={v.registers}
        today={v.today}
      />
    </div>
  );
}
