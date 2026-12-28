import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadReports } from "@/lib/money-reports";
import ReportsView from "@/components/admin/money/ReportsView";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reports" };
export default async function Reports({ searchParams }) {
  const staff = await requireStaff("finance:reports_view"),
    q = (await searchParams) || {};
  // Links sent before the books of one month had their own page.
  if (q.month) redirect(`/admin/finance/books/month?${new URLSearchParams(q)}`);
  const v = await loadReports(staff, q);
  if (!v) redirect("/admin");
  return (
    <div>
      <PageHead title="Reports" back="/admin/money" />
      <ReportsView {...v} />
    </div>
  );
}
