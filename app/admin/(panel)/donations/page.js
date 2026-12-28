import { loadDonations } from "@/lib/aid-page";
import { requireStaff } from "@/lib/session";
import { fmtDate, naira } from "@/lib/format";
import { Badge, DataTable } from "@/components/ui/core";
import { PaperMenu } from "@/components/docs/PaperButtons";
import PageHead from "@/components/shell/PageHead";
import AidTabs from "@/components/admin/AidTabs";

export const dynamic = "force-dynamic";
export const metadata = { title: "Donations" };
export default async function Donations() {
  const staff = await requireStaff("donations:view");
  const { rows, total } = await loadDonations(staff);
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
    {
      key: "paper",
      label: "",
      render: (r) =>
        r.status === "success" && (
          <PaperMenu
            href={`/api/papers/donation/${encodeURIComponent(r.id)}`}
            label="Receipt"
            title="Donation receipt"
          />
        ),
    },
  ];
  return (
    <div className="space-y-5">
      <PageHead title="Donations" sub={`Confirmed total (latest 200): ${naira(total)}`} />
      <AidTabs current="/admin/donations" />
      <DataTable columns={columns} rows={rows} />
    </div>
  );
}
