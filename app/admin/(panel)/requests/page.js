import { requireStaff } from "@/lib/session";
import { listRequests } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { businessMinutesBetween } from "@/lib/hours";
import { divisions } from "@/lib/content";
import { can } from "@/lib/rbac";
import RequestsView from "@/components/admin/RequestsView";
import { Button } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Requests" };
export default async function Requests({ searchParams }) {
  const staff = await requireStaff("requests:view");
  const q = await searchParams;
  const [all, s] = await Promise.all([listRequests(staff), getSettings()]);
  const now = Date.now();
  const rows = all.map((r) => ({ id: r.id, ref: r.ref, source: r.assisted || r.createdByStaff ? r.source || "walk-in" : "online", name: r.contact?.name || "", phone: r.contact?.phone || "", division: r.division, divisionLabel: r.divisionLabel, serviceTitle: r.serviceTitle || "", status: r.status, assignedName: r.assignedName || "", createdMs: r.createdMs, waiting: r.status === "new" && !r.firstResponseAt ? Math.round(businessMinutesBetween(r.createdMs, now, s.schedule)) : null, target: s.responseTargetMinutes, warn: s.warnAfterMinutes }));
  return (
    <div className="space-y-5"><div className="flex flex-wrap items-end justify-between gap-3"><h1 className="!text-3xl">Requests</h1>{can(staff, "requests:create") && <Button href="/admin/requests/new" icon="plus" size="sm">New request</Button>}</div>
      <RequestsView rows={rows} divisions={divisions.map((d) => ({ slug: d.slug, name: d.name }))} initial={{ status: q?.status, division: q?.division, source: q?.source }} /></div>
  );
}
