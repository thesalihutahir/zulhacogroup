import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadRecords } from "@/lib/records-page";
import RecordsView from "@/components/admin/records/RecordsView";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "Company records" };

export default async function Records({ searchParams }) {
  const staff = await requireStaff();
  if (((await searchParams) || {}).tab === "bank") redirect("/admin/finance/match");
  const v = await loadRecords(staff, (await searchParams) || {});
  if (v.denied) redirect("/admin?denied=1");
  if (v.off) redirect("/admin");
  return (
    <div className="space-y-5">
      <PageHead title="Bills, loans and assets" sub="Everything here also goes into the books." />
      <RecordsView tab={v.tab} tabs={v.tabs} data={v.data} divisions={v.divisions} today={v.today} />
    </div>
  );
}
