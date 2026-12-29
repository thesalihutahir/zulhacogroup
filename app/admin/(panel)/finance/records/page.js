import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadRecords } from "@/lib/records-page";
import RecordsView from "@/components/admin/records/RecordsView";
import { PaperMenu } from "@/components/docs/PaperButtons";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "Bills, loans and assets" };

// The tabs that can be saved or printed as a list. Money in cash is on the cash book of the month.
const PAPERS = { assets: "assets", loans: "loans", bills: "bills", owners: "owners" };

export default async function Records({ searchParams }) {
  const staff = await requireStaff();
  if (((await searchParams) || {}).tab === "bank") redirect("/admin/finance/match");
  const v = await loadRecords(staff, (await searchParams) || {});
  if (v.denied) redirect("/admin?denied=1");
  if (v.off) redirect("/admin");
  return (
    <div className="space-y-5">
      <PageHead
        title="Bills, loans and assets"
        sub="Everything here also goes into the books."
        action={
          PAPERS[v.tab] && (
            <PaperMenu
              key={v.tab}
              href={`/api/papers/list/${PAPERS[v.tab]}`}
              title={v.tabs.find((t) => t.id === v.tab)?.label}
              className="!border-card !bg-card"
            />
          )
        }
      />
      <RecordsView
        tab={v.tab}
        tabs={v.tabs}
        data={v.data}
        divisions={v.divisions}
        today={v.today}
        canEdit={v.canEdit}
      />
    </div>
  );
}
