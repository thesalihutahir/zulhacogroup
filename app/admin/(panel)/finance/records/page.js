import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadRecords } from "@/lib/records-page";
import RecordsView from "@/components/admin/records/RecordsView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Company records" };

export default async function Records({ searchParams }) {
  const staff = await requireStaff();
  const v = await loadRecords(staff, (await searchParams) || {});
  if (v.denied) redirect("/admin?denied=1");
  if (v.off) redirect("/admin");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">
          Company records
        </h1>
        <p className="text-muted">
          What the company owns and owes, and every naira between the bank, cash and the owners. Each entry here also
          goes into the ledger.
        </p>
      </div>
      <RecordsView tab={v.tab} tabs={v.tabs} data={v.data} divisions={v.divisions} today={v.today} />
    </div>
  );
}
