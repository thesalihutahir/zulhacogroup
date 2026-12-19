import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { activityRow } from "@/lib/core/activity-text.js";
import ActivityList from "@/components/admin/ActivityList";

export const dynamic = "force-dynamic";
export const metadata = { title: "Activity log" };
export default async function Activity() {
  await requireStaff("activity:view");
  const s = await db().collection("activity").orderBy("at", "desc").limit(200).get();
  const rows = s.docs.map(snap);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Activity log</h1>
        <p className="text-muted">
          The latest 200 actions. Tap one for the details. Entries cannot be edited or deleted from the website.
        </p>
      </div>
      <ActivityList rows={rows.map(activityRow)} />
    </div>
  );
}
