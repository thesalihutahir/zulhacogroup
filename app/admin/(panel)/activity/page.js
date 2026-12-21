import { requireStaff } from "@/lib/session";
import { loadActivity } from "@/lib/activity-page";
import ActivityList from "@/components/admin/ActivityList";

export const dynamic = "force-dynamic";
export const metadata = { title: "Activity log" };
export default async function Activity() {
  const staff = await requireStaff("activity:view");
  const { rows } = await loadActivity(staff);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.25rem] !font-semibold !tracking-[-0.02em]">Activity log</h1>
        <p className="text-muted">
          The latest 200 actions. Tap one for the details. Entries cannot be edited or deleted from the website.
        </p>
      </div>
      <ActivityList rows={rows} />
    </div>
  );
}
