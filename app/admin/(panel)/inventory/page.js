import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadInventory } from "@/lib/inventory-page";
import InventoryView from "@/components/admin/inventory/InventoryView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Stock and suppliers" };
export default async function Inventory() {
  const staff = await requireStaff("inventory:view");
  const v = await loadInventory(staff);
  if (v.denied || v.off) redirect("/admin");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[clamp(1.75rem,5vw,2.5rem)] !font-bold !leading-[1.05] !tracking-[-0.035em]">
          Stock and suppliers
        </h1>
        <p className="text-muted">Track materials, reorder before you run out, and approve purchases.</p>
      </div>
      <InventoryView {...v} />
    </div>
  );
}
