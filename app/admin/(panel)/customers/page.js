import { requireStaff } from "@/lib/session";
import { loadCustomerList } from "@/lib/customers-page";
import PageHead from "@/components/shell/PageHead";
import CustomersView from "@/components/admin/customers/CustomersView";
import { Button } from "@/components/ui/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Customers" };

export default async function Customers() {
  const staff = await requireStaff("customers:view");
  const { rows, seesMoney, canAdd, feedbackWaiting } = await loadCustomerList(staff);
  return (
    <div>
      <PageHead
        title="Customers"
        action={
          canAdd && (
            <Button href="/admin/customers/new" icon="plus" size="sm">
              New customer
            </Button>
          )
        }
      />
      <CustomersView rows={rows} seesMoney={seesMoney} feedbackWaiting={feedbackWaiting} />
    </div>
  );
}
