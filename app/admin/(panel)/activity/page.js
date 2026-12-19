import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { fmtDate } from "@/lib/format";
import { DataTable } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Activity log" };
export default async function Activity() {
  await requireStaff("activity:view");
  const s = await db().collection("activity").orderBy("at", "desc").limit(200).get();
  const rows = s.docs.map(snap);
  const columns = [
    { key: "at", label: "When", render: (r) => fmtDate(r.at) },
    { key: "actor", label: "Who", render: (r) => r.actor?.name || r.actor?.email || "system" },
    { key: "action", label: "Action" },
    { key: "ref", label: "Record", render: (r) => r.ref?.ref || r.ref?.id || "" },
    {
      key: "detail",
      label: "Detail",
      render: (r) => <span className="break-words text-muted">{r.detail ? JSON.stringify(r.detail) : ""}</span>,
    },
  ];
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.5rem] !font-semibold !tracking-[-0.02em]">Activity log</h1>
        <p className="text-muted">The latest 200 actions. Entries cannot be edited or deleted from the website.</p>
      </div>
      <DataTable columns={columns} rows={rows} />
    </div>
  );
}
