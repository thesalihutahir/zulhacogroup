import "server-only";
import { db, snap } from "@/lib/firebase-admin";
import { can, visibleDivisions } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { moduleOn } from "@/lib/modules";
import { divisions } from "@/lib/content";

/**
 * Stock and suppliers: stock items and purchases in the divisions this person may see, every supplier,
 * and what they may do. Returns { denied } without inventory:view, { off } when Inventory is switched off.
 */
export async function loadInventory(staff) {
  if (!can(staff, "inventory:view")) return { denied: true };
  if (!moduleOn(await getSettings(), "inventory")) return { off: true };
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
  return {
    stock,
    suppliers,
    purchases,
    divisions: divisions.map((d) => ({ slug: d.slug, name: d.name })),
    canEdit: can(staff, "inventory:edit"),
    canApprove: can(staff, "inventory:purchase_approve"),
    me: staff.uid,
  };
}
