import { requireStaff } from "@/lib/session";
import { loadGovernance } from "@/lib/governance-page";
import GovernanceView from "@/components/admin/governance/GovernanceView";
import PageHead from "@/components/shell/PageHead";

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
      <PageHead title="Company papers" sub="Deadlines, tax, registers and documents." />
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
