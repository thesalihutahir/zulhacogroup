import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { fmtDate, naira } from "@/lib/format";
import { Badge, DataTable } from "@/components/ui/core";
import AidTabs from "@/components/admin/AidTabs";

export const dynamic = "force-dynamic";
export const metadata = { title: "Donations" };
export default async function Donations() {
  await requireStaff("donations:view");
  const s = await db().collection("donations").orderBy("createdAt", "desc").limit(200).get();
  const rows = s.docs.map(snap);
  const total = rows.filter((r) => r.status === "success").reduce((a, r) => a + r.amount, 0);
  const columns = [
    { key: "createdAt", label: "Date", render: (r) => fmtDate(r.createdAt) },
    { key: "reference", label: "Reference" },
    { key: "donor", label: "Donor", render: (r) => (r.anonymous ? "Anonymous" : r.name || r.email) },
    { key: "amount", label: "Amount", render: (r) => naira(r.amount) },
    {
      key: "status",
      label: "Status",
      render: (r) => (
        <Badge tone={r.status === "success" ? "success" : r.status === "pending" ? "warning" : "danger"} dot>
          {r.status}
        </Badge>
      ),
    },
  ];
  return (
    <div className="space-y-5">
      <div>
        <AidTabs current="/admin/donations" />
        <h1 className="mt-4 !text-[1.375rem] !font-semibold !tracking-[-0.02em]">Donations</h1>
        <p className="text-muted">
          Confirmed total (latest 200): <strong className="font-normal text-fg">{naira(total)}</strong>. Donations
          should be authorised, recorded and reported.
        </p>
      </div>
      <DataTable columns={columns} rows={rows} />
    </div>
  );
}
