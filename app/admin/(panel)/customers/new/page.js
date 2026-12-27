import { requireStaff } from "@/lib/session";
import PageHead from "@/components/shell/PageHead";
import NewCustomer from "@/components/admin/customers/NewCustomer";

export const metadata = { title: "New customer" };

export default async function NewCustomerPage() {
  await requireStaff("requests:create");
  return (
    <div>
      <PageHead title="New customer" />
      <NewCustomer />
    </div>
  );
}
