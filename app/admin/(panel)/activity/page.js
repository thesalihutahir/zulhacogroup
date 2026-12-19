import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { fmtDate } from "@/lib/format";
import { describeActivity } from "@/lib/core/activity-text.js";

export const dynamic = "force-dynamic";
export const metadata = { title: "Activity log" };
export default async function Activity() {
  await requireStaff("activity:view");
  const s = await db().collection("activity").orderBy("at", "desc").limit(200).get();
  const rows = s.docs.map(snap);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.5rem] !font-semibold !tracking-[-0.02em]">Activity log</h1>
        <p className="text-muted">The latest 200 actions. Entries cannot be edited or deleted from the website.</p>
      </div>
      <ul className="divide-y divide-line rounded-card bg-card px-4 shadow-sm sm:px-5">
        {rows.length ? (
          rows.map((r) => (
            <li
              key={r.id}
              className="flex flex-col gap-0.5 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
            >
              <span className="min-w-0 break-words">{describeActivity(r)}</span>
              <span className="shrink-0 text-xs text-muted">{fmtDate(r.at)}</span>
            </li>
          ))
        ) : (
          <li className="py-4 text-sm text-muted">No activity yet.</li>
        )}
      </ul>
    </div>
  );
}
