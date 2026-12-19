import { requireStaff } from "@/lib/session";
import { marketingGate } from "@/lib/marketing-nav";
import { loadPosts, loadCampaigns } from "@/lib/marketing";
import MarketingNav from "@/components/admin/marketing/MarketingNav";
import MonthCalendar from "@/components/admin/marketing/MonthCalendar";
import { Button } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Content calendar" };
export default async function Calendar() {
  const staff = await requireStaff("marketing:view");
  const tabs = await marketingGate(staff);
  const [posts, campaigns] = await Promise.all([loadPosts(), loadCampaigns()]);
  const items = [
    ...posts
      .filter((p) => p.date)
      .map((p) => ({
        id: `p${p.id}`,
        kind: "post",
        date: new Date(p.date).toISOString().slice(0, 10),
        label: p.title,
        href: `/admin/content/posts/${p.id}`,
        tone: p.published ? "success" : "warning",
        badge: p.published ? "Published" : "Draft",
      })),
    ...campaigns.flatMap((c) =>
      [
        [c.startsAt, "starts"],
        [c.endsAt, "ends"],
      ]
        .filter(([d]) => d)
        .map(([d, w]) => ({
          id: `c${c.id}${w}`,
          kind: "campaign",
          date: d,
          label: `${c.name} ${w}`,
          href: "/admin/marketing/campaigns",
          tone: "info",
          badge: "Campaign",
        }))
    ),
  ];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Content calendar</h1>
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
