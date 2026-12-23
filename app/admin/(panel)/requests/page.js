import { requireStaff } from "@/lib/session";
import { listRequests } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { requestListRow } from "@/lib/core/requests-list.js";
import { divisions } from "@/lib/content";
import { can } from "@/lib/rbac";
import { loadLeads } from "@/lib/leads";
import CallbackLeads from "@/components/admin/CallbackLeads";
import RequestsView from "@/components/admin/RequestsView";
import { Button } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Requests" };
export default async function Requests({ searchParams }) {
  const staff = await requireStaff("requests:view");
  const q = await searchParams;
  const [all, s, leads] = await Promise.all([listRequests(staff), getSettings(), loadLeads(staff)]);
  const now = Date.now();
  const rows = all.map((r) => requestListRow(r, s, now));
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">Requests</h1>
        {can(staff, "requests:create") && (
          <Button href="/admin/requests/new" icon="plus" size="sm">
            New request
          </Button>
        )}
      </div>
      <CallbackLeads
        leads={leads}
        names={Object.fromEntries([["group", "Group"], ...divisions.map((d) => [d.slug, d.name])])}
      />
      <RequestsView
        rows={rows}
        divisions={divisions.map((d) => ({ slug: d.slug, name: d.name }))}
        initial={{ status: q?.status, division: q?.division, source: q?.source }}
      />
    </div>
  );
}
