import { json, staffGuard } from "@/lib/api";
import { listRequests } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { can } from "@/lib/rbac";
import { loadLeads } from "@/lib/leads";
import { divisions } from "@/lib/content";
import { REQUEST_STATUS } from "@/lib/constants";
import { leadRow } from "@/lib/core/app-shape.js";
import { requestListRow, SOURCE_OPTIONS, REQUEST_SOURCE } from "@/lib/core/requests-list.js";

export const dynamic = "force-dynamic";

/** The Requests page for the Android app: the same rows, call-backs and filters as /admin/requests. */
export async function GET(req) {
  const g = await staffGuard("requests:view");
  if (g.error) return g.error;
  const status = new URL(req.url).searchParams.get("status");
  const [all, s, leads] = await Promise.all([listRequests(g.staff), getSettings(), loadLeads(g.staff)]);
  const now = Date.now();
  const items = all
    .filter((r) => !status || r.status === status)
    .map((r) => {
      const row = requestListRow(r, s, now);
      return { ...row, service: row.serviceTitle }; // `service`: read by app builds before Build 4
    });
  return json({
    items,
    leads: leads.map(leadRow),
    canCreate: can(g.staff, "requests:create"),
    sources: SOURCE_OPTIONS,
    sourceLabels: REQUEST_SOURCE,
    statuses: Object.entries(REQUEST_STATUS).map(([value, label]) => ({ value, label })),
    divisions: [
      ...divisions.map((d) => ({ value: d.slug, label: d.name })),
      { value: "group", label: "General" },
    ],
    divisionNames: Object.fromEntries([["group", "Group"], ...divisions.map((d) => [d.slug, d.name])]),
  });
}
