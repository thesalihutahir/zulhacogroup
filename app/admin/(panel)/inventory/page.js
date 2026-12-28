import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { loadInventory } from "@/lib/inventory-page";
import InventoryView from "@/components/admin/inventory/InventoryView";
import { PaperMenu } from "@/components/docs/PaperButtons";
import PageHead from "@/components/shell/PageHead";

export const dynamic = "force-dynamic";
export const metadata = { title: "Stock and suppliers" };
export default async function Inventory() {
  const staff = await requireStaff("inventory:view");
  const v = await loadInventory(staff);
  if (v.denied || v.off) redirect("/admin");
  return (
    <div className="space-y-5">
      <PageHead
        title="Stock and suppliers"
        sub="Materials, when to reorder, and purchases."
        action={<PaperMenu href="/api/papers/list/stock" title="Stock list" className="!border-card !bg-card" />}
      />
      <InventoryView {...v} />
    </div>
  );
}
