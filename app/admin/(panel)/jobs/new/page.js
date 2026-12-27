import { requireStaff } from "@/lib/session";
import { can } from "@/lib/rbac";
import { loadNewRequest } from "@/lib/new-request-page";
import { loadPricing } from "@/lib/pricing-page";
import { PageHeader } from "@/components/ui/app";
import NewJob from "@/components/admin/jobs/NewJob";

export const dynamic = "force-dynamic";
export const metadata = { title: "New job" };

/** The front desk sale: customer, item, price, then the quote or the payment. */
export default async function NewJobPage({ searchParams }) {
  const staff = await requireStaff("requests:create");
  const q = (await searchParams) || {};
  const [{ divisions, lead }, pricing] = await Promise.all([
    loadNewRequest(staff, String(q.lead || "")),
    loadPricing(staff),
  ]);
  // Prints first; ?division= (from a division's page) wins.
  const first = divisions.find((d) => d.slug === q.division);
  return (
    <div>
      <PageHeader title="New job" back="/admin/jobs" backLabel="Jobs" />
      <NewJob
        divisions={first ? [first, ...divisions.filter((d) => d !== first)] : divisions}
        priceList={(pricing?.items || []).filter((x) => x.active !== false)}
        rules={pricing?.rules || {}}
        lead={lead}
        canPrice={can(staff, "quotes:create")}
        canPay={can(staff, "payments:take") || can(staff, "payments:record")}
      />
    </div>
  );
}
