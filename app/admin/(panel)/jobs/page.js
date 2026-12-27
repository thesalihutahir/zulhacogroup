import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { loadJobs } from "@/lib/jobs-page";
import { isOpen } from "@/lib/core/jobs-list.js";
import { Button } from "@/components/ui/core";
import PageHead from "@/components/shell/PageHead";
import CallbackLeads from "@/components/admin/CallbackLeads";
import JobsView from "@/components/admin/jobs/JobsView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Jobs" };

/**
 * Every job in one list, from the first request to the handover (27 Dec 2026: replaces Requests and Orders).
 * ?owes=1 is "Take payment" from Home: only the jobs with something left to pay, and each opens the payment sheet.
 */
export default async function Jobs({ searchParams }) {
  const staff = await requireStaff();
  if (!can(staff, "requests:view") && !can(staff, "orders:view")) redirect("/admin?denied=1");
  const q = (await searchParams) || {};
  const { rows, leads, divisions, canCreate, canHandOver } = await loadJobs(staff);
  const view = { divisions, canCreate, canHandOver, initial: { step: q.step, division: q.division, q: q.q } };
  if (q.owes)
    return (
      <div>
        <PageHead title="Take payment" sub="Whose job is it for?" back="/admin" />
        <JobsView {...view} rows={rows.filter((r) => r.owed > 0 && r.step !== "stopped")} paying />
      </div>
    );
  return (
    <div>
      <PageHead
        title="Jobs"
        sub={`${rows.filter(isOpen).length} open`}
        tools={canHandOver ? ["search", "scan"] : ["search"]}
        action={
          canCreate && (
            <Button href="/admin/jobs/new" icon="plus" size="sm">
              New job
            </Button>
          )
        }
      />
      <div className="space-y-3.5">
        <CallbackLeads
          leads={leads}
          names={Object.fromEntries([["group", "Group"], ...divisions.map((d) => [d.slug, d.name])])}
        />
        <JobsView {...view} rows={rows} />
      </div>
    </div>
  );
}
