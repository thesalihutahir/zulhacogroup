import { requireStaff } from "@/lib/session";
import { loadCustomers } from "@/lib/customers-page";
import { DataTable } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Customers" };
export default async function Customers() {
  await requireStaff("customers:view");
  const rows = await loadCustomers();
  const columns = [
    {
      key: "name",
      label: "Customer",
      render: (c) => (
        <span>
          {c.name}
          <span className="block text-xs text-muted">{c.organisation}</span>
        </span>
      ),
    },
    { key: "email", label: "Email" },
    { key: "phone", label: "Phone" },
    { key: "city", label: "City" },
    { key: "lastRequest", label: "Last request" },
  ];
  return (
    <div className="space-y-5">
      <h1 className="!text-[1.25rem] !font-semibold !tracking-[-0.02em]">Customers</h1>
      <DataTable columns={columns} rows={rows} />
    </div>
  );
}
