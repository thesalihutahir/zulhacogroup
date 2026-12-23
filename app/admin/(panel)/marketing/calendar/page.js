import { requireStaff } from "@/lib/session";
import { marketingGate } from "@/lib/marketing-nav";
import { loadCalendar } from "@/lib/marketing-page";
import MarketingNav from "@/components/admin/marketing/MarketingNav";
import MonthCalendar from "@/components/admin/marketing/MonthCalendar";
import { Button } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Content calendar" };
export default async function Calendar() {
  const staff = await requireStaff("marketing:view");
  const tabs = await marketingGate(staff);
  const { items } = await loadCalendar();
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">
            Content calendar
          </h1>
          <p className="text-muted">Posts and campaigns by date.</p>
        </div>
        <Button href="/admin/content/posts/new" icon="plus" size="sm">
          New post
        </Button>
      </div>
      <MarketingNav tabs={tabs} />
      <MonthCalendar items={items} />
    </div>
  );
}
