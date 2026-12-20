import { json, staffGuard } from "@/lib/api";
import { can } from "@/lib/rbac";
import { loadDashData } from "@/lib/dash";
import { loadLeads } from "@/lib/leads";
import { todaySummary } from "@/lib/core/app-shape.js";

export const dynamic = "force-dynamic";

/** The app's Today screen. Sections the person can't open are left out instead of showing zero. */
export async function GET() {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const s = g.staff;
  const [d, leads] = await Promise.all([loadDashData(s, null), loadLeads(s)]);
  return json(
    todaySummary({
      requests: can(s, "requests:view") ? d.requests : null,
      orders: can(s, "orders:view") ? d.orders : null,
      tasks: can(s, "tasks:view_own") && d.settings.modules?.tasks !== false ? d.myTasks : null,
      leads: can(s, "requests:create") ? leads : null,
      unpaid: d.unpaidInvoices,
    })
  );
}
