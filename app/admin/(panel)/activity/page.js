import { requireStaff } from "@/lib/session";
import { loadActivity } from "@/lib/activity-page";
import ActivityList from "@/components/admin/ActivityList";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "Activity log" };
export default async function Activity() {
  const staff = await requireStaff("activity:view");
  const { rows } = await loadActivity(staff);
  return (
    <div className="space-y-5">
      <PageHead title="Who did what" sub="The latest 200 actions. Nobody can edit or delete these from here." />
      <ActivityList rows={rows} />
    </div>
  );
}
