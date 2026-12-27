// The Jobs list for the website (/admin/jobs) and the Android app (/api/app/jobs).
import { listRequests, listOrders } from "@/lib/queries";
import { can } from "@/lib/rbac";
import { loadLeads } from "@/lib/leads";
import { divisions } from "@/lib/content";
import { jobRows } from "@/lib/core/jobs-list.js";

export const mayHandOver = (staff) => can(staff, "orders:handover") || can(staff, "orders:edit");

/** Every job this person may see, the website call-backs waiting, and what they may do from the list. */
export async function loadJobs(staff) {
  const sees = { requests: can(staff, "requests:view"), orders: can(staff, "orders:view") };
  const [requests, orders, leads] = await Promise.all([
    sees.requests ? listRequests(staff) : [],
    sees.orders ? listOrders(staff) : [],
    sees.requests ? loadLeads(staff) : [],
  ]);
  return {
    rows: jobRows(requests, orders),
    leads,
    divisions: divisions.map((d) => ({ slug: d.slug, name: d.name })),
    canCreate: can(staff, "requests:create"),
    canHandOver: mayHandOver(staff),
  };
}
