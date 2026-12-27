import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { listOrders } from "@/lib/queries";
import { handoverCard } from "@/lib/counter";
import { mayHandOver } from "@/lib/jobs-page";
import { PageHeader } from "@/components/ui/app";
import HandOver from "@/components/admin/jobs/HandOver";

export const dynamic = "force-dynamic";
export const metadata = { title: "Hand over" };

/** Hand a finished job to its customer: scan, type the code, or check the phone number when there is none. */
export default async function HandOverPage({ searchParams }) {
  const staff = await requireStaff();
  const q = (await searchParams) || {};
  const ready = mayHandOver(staff)
    ? (await listOrders(staff))
        .filter((o) => ["ready", "delivered"].includes(o.status))
        .filter((o) => can(staff, "orders:handover", o.division) || can(staff, "orders:edit", o.division))
        .map(handoverCard)
    : [];
  return (
    <div className="mx-auto max-w-lg">
      <PageHeader title="Hand over" back="/admin/jobs" backLabel="Jobs" />
      <HandOver
        ready={ready}
        me={staff.name || staff.email}
        canPay={can(staff, "payments:take") || can(staff, "payments:record")}
        initial={{ code: String(q.code || "").slice(0, 120), tab: q.job ? "none" : "", job: String(q.job || "") }}
      />
    </div>
  );
}
