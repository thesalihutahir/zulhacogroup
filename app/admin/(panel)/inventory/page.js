import { redirect } from "next/navigation";
import { db, snap } from "@/lib/firebase-admin";
import { requireStaff } from "@/lib/session";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions } from "@/lib/content";
import InventoryView from "@/components/admin/inventory/InventoryView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Stock and suppliers" };
export default async function Inventory() {
  const staff = await requireStaff("inventory:view");
  if (!moduleOn(await getSettings(), "inventory")) redirect("/admin");
  const vis = visibleDivisions(staff, "inventory:view"),
    inV = (d) => !vis || vis.includes(d) || d === "group";
  const [st, su, pu] = await Promise.all([
    db().collection("stock").limit(500).get(),
    db().collection("suppliers").limit(300).get(),
    db().collection("purchases").orderBy("createdAt", "desc").limit(200).get(),
  ]);
  const stock = st.docs
    .map(snap)
    .filter((s) => inV(s.division))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((s) => ({
      id: s.id,
      name: s.name,
      sku: s.sku || "",
      division: s.division,
      unit: s.unit,
      quantity: s.quantity || 0,
      reorderLevel: s.reorderLevel || 0,
      unitCost: s.unitCost || 0,
      supplierId: s.supplierId || "",
      location: s.location || "",
      notes: s.notes || "",
    }));
  const suppliers = su.docs
    .map(snap)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((s) => ({
      id: s.id,
      name: s.name,
      contact: s.contact || "",
      phone: s.phone || "",
      email: s.email || "",
      address: s.address || "",
      notes: s.notes || "",
      active: s.active !== false,
    }));
  const purchases = pu.docs
    .map(snap)
    .filter((p) => inV(p.division))
    .map((p) => ({
      id: p.id,
      number: p.number,
      supplierName: p.supplierName,
      division: p.division,
      total: p.total,
      status: p.status,
      createdMs: p.createdMs,
      items: p.items,
    }));
  return (
    <div className="space-y-5">
      <div>
        <h1 className="!text-[1.375rem] !font-semibold !tracking-[-0.02em]">Stock and suppliers</h1>
        <p className="text-muted">Track materials, reorder before you run out, and approve purchases.</p>
      </div>
      <InventoryView
        stock={stock}
        suppliers={suppliers}
        purchases={purchases}
        divisions={divisions.map((d) => ({ slug: d.slug, name: d.name }))}
        canEdit={can(staff, "inventory:edit")}
        canApprove={can(staff, "inventory:purchase_approve")}
        me={staff.uid}
      />
    </div>
  );
}
