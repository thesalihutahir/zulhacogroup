import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { fmtDate } from "@/lib/format";
import { DataTable } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Customers" };
export default async function Customers() {
  await requireStaff("customers:view");
  const s = await db().collection("customers").limit(500).get();
  const rows = s.docs.map(snap).sort((a, b) => (b.lastRequestAt || 0) - (a.lastRequestAt || 0));
  const columns = [
    {
      key: "name",
      label: "Customer",
      render: (c) => (
        <span>
          {c.name || "–"}
          <span className="block text-xs text-muted">{c.organisation || ""}</span>
        </span>
      ),
    },
    { key: "email", label: "Email", render: (c) => c.email || "–" },
    { key: "phone", label: "Phone" },
    { key: "city", label: "City" },
    { key: "lastRequestAt", label: "Last request", render: (c) => (c.lastRequestAt ? fmtDate(c.lastRequestAt) : "–") },
  ];
  return (
    <div className="space-y-5">
      <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Customers</h1>
      <DataTable columns={columns} rows={rows} />
    </div>
  );
}
