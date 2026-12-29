import { naira } from "@/lib/format";
import { z } from "zod";
import { notifyUser, notifyCapability } from "@/lib/notify";
import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { can } from "@/lib/rbac";
import { nextPo } from "@/lib/refs";
import { DIVISION_CODES } from "@/lib/constants";
import { audit } from "@/lib/audit";

const div = z.string().refine((d) => d in DIVISION_CODES);
const item = z.object({
  name: z.string().min(2).max(120),
  sku: z.string().max(40).optional().default(""),
  division: div,
  unit: z.string().min(1).max(20),
  reorderLevel: z.number().min(0).max(1e9).default(0),
  unitCost: z.number().min(0).max(1e12).default(0),
  supplierId: z.string().max(80).optional().nullable(),
  location: z.string().max(80).optional().default(""),
  notes: z.string().max(500).optional().default(""),
});
const supplier = z.object({
  name: z.string().min(2).max(120),
  contact: z.string().max(120).optional().default(""),
  phone: z.string().max(30).optional().default(""),
  email: z.string().email().or(z.literal("")).optional().default(""),
  address: z.string().max(300).optional().default(""),
  notes: z.string().max(500).optional().default(""),
  active: z.boolean().default(true),
});
const line = z.object({
  name: z.string().min(1).max(120),
  qty: z.number().positive().max(1e9),
  unitCost: z.number().min(0).max(1e12),
  stockItemId: z.string().max(80).optional().nullable(),
});
const purchase = z.object({
  supplierId: z.string().min(1).max(80),
  division: div,
  items: z.array(line).min(1).max(40),
  notes: z.string().max(500).optional().default(""),
});

async function move(me, itemSnap, type, qty, reason, ref) {
  const cur = Number(itemSnap.quantity) || 0,
    delta = type === "in" ? qty : type === "out" ? -qty : qty - cur;
  if (type === "out" && qty > cur) throw new Error(`Only ${cur} ${itemSnap.unit} on hand.`);
  await db()
    .collection("stock")
    .doc(itemSnap.id)
    .update({ quantity: FieldValue.increment(delta), updatedAt: FieldValue.serverTimestamp() });
  await db()
    .collection("stockMoves")
    .add({
      itemId: itemSnap.id,
      itemName: itemSnap.name,
      type,
      qty: delta,
      reason: String(reason || "").slice(0, 200),
      ref: ref || null,
      by: me.name || me.email,
      at: Date.now(),
    });
}

export async function POST(req) {
  const b = await readJson(req);
  const g = await staffGuard("inventory:view");
  if (g.error) return g.error;
  const me = g.staff,
    who = me.name || me.email;
  try {
    switch (b?.action) {
      case "stock.save": {
        const p = item.safeParse(b.item);
        if (!p.success) return bad("Check the stock item details.");
        if (!can(me, "inventory:edit", p.data.division)) return bad("You cannot edit stock for this division.", 403);
        const data = { ...p.data, supplierId: p.data.supplierId || null, updatedAt: FieldValue.serverTimestamp() };
        if (b.id) {
          const d = await db().collection("stock").doc(b.id).get();
          if (!d.exists) return bad("Item not found", 404);
          await d.ref.update(data);
          await audit(me, "stock.update", { id: b.id });
          return json({ ok: true, id: b.id });
        }
        const r = await db()
          .collection("stock")
          .add({ ...data, quantity: 0, createdAt: FieldValue.serverTimestamp() });
        await audit(me, "stock.create", { id: r.id });
        return json({ ok: true, id: r.id });
      }
      case "stock.move": {
        const d = await db()
          .collection("stock")
          .doc(String(b.id || ""))
          .get();
        if (!d.exists) return bad("Item not found", 404);
        const it = snap(d);
        if (!can(me, "inventory:edit", it.division)) return bad("You cannot change stock for this division.", 403);
        const qty = Number(b.qty);
        if (!(qty >= 0) || (b.type !== "adjust" && qty <= 0) || !["in", "out", "adjust"].includes(b.type))
          return bad("Enter a valid quantity.");
        await move(me, it, b.type, qty, b.reason);
        await audit(me, "stock.move", { id: it.id, label: it.name }, { type: b.type, qty });
        return json({ ok: true });
      }
      case "stock.delete": {
        const d = await db()
          .collection("stock")
          .doc(String(b.id || ""))
          .get();
        if (!d.exists) return bad("Not found", 404);
        if (!can(me, "inventory:edit", d.data().division)) return bad("Not permitted", 403);
        await d.ref.delete();
        await audit(me, "stock.delete", { id: d.id });
        return json({ ok: true });
      }
      case "supplier.save": {
        if (!can(me, "inventory:edit")) return bad("You cannot edit suppliers.", 403);
        const p = supplier.safeParse(b.supplier);
        if (!p.success) return bad("Check the supplier details.");
        if (b.id) {
          await db()
            .collection("suppliers")
            .doc(b.id)
            .update({ ...p.data, updatedAt: FieldValue.serverTimestamp() });
          await audit(me, "supplier.update", { id: b.id });
          return json({ ok: true, id: b.id });
        }
        const r = await db()
          .collection("suppliers")
          .add({ ...p.data, createdAt: FieldValue.serverTimestamp() });
        await audit(me, "supplier.create", { id: r.id });
        return json({ ok: true, id: r.id });
      }
      case "purchase.create": {
        const p = purchase.safeParse(b.purchase);
        if (!p.success) return bad("Check the purchase details.");
        if (!can(me, "inventory:edit", p.data.division))
          return bad("You cannot create purchases for this division.", 403);
        const s = await db().collection("suppliers").doc(p.data.supplierId).get();
        if (!s.exists) return bad("Supplier not found.");
        const total = Math.round(p.data.items.reduce((a, i) => a + i.qty * i.unitCost, 0) * 100) / 100,
          number = await nextPo();
        const r = await db()
          .collection("purchases")
          .add({
            ...p.data,
            number,
            supplierName: s.data().name,
            total,
            status: "pending_approval",
            createdBy: me.uid,
            createdByName: who,
            createdAt: FieldValue.serverTimestamp(),
            createdMs: Date.now(),
          });
        await notifyCapability(
          "inventory:purchase_approve",
          p.data.division,
          {
            title: `Purchase to approve: ${number}`,
            body: `${s.data().name} · ${naira(total)}`,
            href: "/admin/inventory",
            type: "approval",
          },
          { excludeUid: me.uid }
        );
        await audit(me, "purchase.create", { id: r.id, ref: number }, { total });
        return json({ ok: true, id: r.id });
      }
      case "purchase.approve":
      case "purchase.reject": {
        const d = await db()
          .collection("purchases")
          .doc(String(b.id || ""))
          .get();
        if (!d.exists) return bad("Not found", 404);
        const x = snap(d);
        if (!can(me, "inventory:purchase_approve", x.division))
          return bad("You cannot approve purchases for this division.", 403);
        if (x.status !== "pending_approval") return bad("This purchase has already been decided.");
        if (x.createdBy === me.uid) return bad("You cannot approve a purchase you created.", 403);
        const to = b.action === "purchase.approve" ? "approved" : "rejected";
        await d.ref.update({ status: to, decidedBy: who, decidedAt: FieldValue.serverTimestamp() });
        await notifyUser(x.createdBy, { title: `Purchase ${x.number} ${to}`, href: "/admin/inventory", type: "money" });
        await audit(me, `purchase.${to}`, { id: x.id, ref: x.number });
        return json({ ok: true });
      }
      case "purchase.ordered":
      case "purchase.receive":
      case "purchase.cancel": {
        const d = await db()
          .collection("purchases")
          .doc(String(b.id || ""))
          .get();
        if (!d.exists) return bad("Not found", 404);
        const x = snap(d);
        if (!can(me, "inventory:edit", x.division)) return bad("Not permitted", 403);
        if (b.action === "purchase.ordered") {
          if (x.status !== "approved") return bad("Only approved purchases can be marked as ordered.");
          await d.ref.update({ status: "ordered", orderedAt: FieldValue.serverTimestamp() });
        } else if (b.action === "purchase.cancel") {
          if (["received", "cancelled"].includes(x.status)) return bad("This purchase is closed.");
          await d.ref.update({ status: "cancelled" });
        } else {
          if (!["approved", "ordered"].includes(x.status))
            return bad("Only approved or ordered purchases can be received.");
          for (const i of x.items)
            if (i.stockItemId) {
              const sd = await db().collection("stock").doc(i.stockItemId).get();
              if (sd.exists) await move(me, snap(sd), "in", i.qty, `Received on ${x.number}`, x.number);
            }
          await d.ref.update({ status: "received", receivedAt: FieldValue.serverTimestamp(), receivedBy: who });
        }
        await audit(me, b.action, { id: x.id, ref: x.number });
        return json({ ok: true });
      }
      default:
        return bad("Unknown action");
    }
  } catch (e) {
    return bad(e.message || "Something went wrong");
  }
}
