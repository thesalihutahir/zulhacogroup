import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { fmtDate } from "@/lib/format";

export const metadata = { title: "Activity log" };
export default async function Activity() {
  await requireStaff("activity:read");
  const s = await db().collection("activity").orderBy("at", "desc").limit(200).get();
  const rows = s.docs.map(snap);
  return (
    <div className="space-y-4"><h1 className="!text-3xl">Activity log</h1><p className="text-slate">The latest 200 actions. Entries cannot be edited or deleted from the website.</p>
      <div className="card overflow-x-auto"><table className="table"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>Detail</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id}><td>{fmtDate(r.at)}</td><td>{r.actor?.name || r.actor?.email || "system"}</td><td>{r.action}</td><td>{r.ref?.ref || r.ref?.id || ""}</td><td className="max-w-xs break-words text-slate">{r.detail ? JSON.stringify(r.detail) : ""}</td></tr>)}</tbody></table></div></div>
  );
}
