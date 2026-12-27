import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { loadJobs } from "@/lib/jobs-page";
import { isOpen } from "@/lib/core/jobs-list.js";
import { Button } from "@/components/ui/core";
import { PageHeader } from "@/components/ui/app";
import CallbackLeads from "@/components/admin/CallbackLeads";
import JobsView from "@/components/admin/jobs/JobsView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Jobs" };

/** Every job in one list, from the first request to the handover (27 Dec 2026: replaces Requests and Orders). */
export default async function Jobs({ searchParams }) {
  const staff = await requireStaff();
  if (!can(staff, "requests:view") && !can(staff, "orders:view")) redirect("/admin?denied=1");
  const q = (await searchParams) || {};
  const { rows, leads, divisions, canCreate, canHandOver } = await loadJobs(staff);
  const open = rows.filter(isOpen).length;
  return (
    <div>
      <PageHeader
        title="Jobs"
        sub={`${open} open`}
        action={
          <div className="flex gap-2">
            {canHandOver && (
              <Button href="/admin/scan" icon="qr" variant="outline" className="!bg-card">
                Hand over
              </Button>
            )}
            {canCreate && (
              <Button href="/admin/jobs/new" icon="plus">
                New job
              </Button>
            )}
          </div>
        }
      />
      <div className="space-y-4">
        <CallbackLeads
          leads={leads}
          names={Object.fromEntries([["group", "Group"], ...divisions.map((d) => [d.slug, d.name])])}
        />
        <JobsView
          rows={rows}
          divisions={divisions}
          canCreate={canCreate}
          canHandOver={canHandOver}
          initial={{ step: q.step, division: q.division, q: q.q }}
        />
      </div>
    </div>
  );
}
