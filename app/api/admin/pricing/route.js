import { z } from "zod";
import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { can } from "@/lib/rbac";
import { DIVISION_CODES } from "@/lib/constants";
import { audit } from "@/lib/audit";
import { forget } from "@/lib/memo";
import { asItem, rulesFromForm } from "@/lib/core/pricing-form.js";

const money = z.number().min(0).max(1e10);
const item = z.object({
  name: z.string().min(2).max(120),
  division: z.string().refine((d) => d in DIVISION_CODES && d !== "group"),
  category: z.string().max(60).optional().default(""),
  unit: z.string().min(1).max(20),
  materialPerUnit: money.default(0),
  labourPerUnit: money.default(0),
  setupCost: money.default(0),
  overheadPct: z.number().min(0).max(500).nullable().default(null), // empty = the pricing rules
  profitPct: z.number().min(0).max(1000).nullable().default(null),
  marketPerUnit: money.nullable().default(null),
  minQty: z.number().int().min(0).max(1e7).default(0),
  options: z
    .array(z.object({ label: z.string().min(1).max(80), costPerUnit: money }))
    .max(20)
    .default([]),
  notes: z.string().max(500).optional().default(""),
  active: z.boolean().default(true),
});
const pct = (max) => z.number().min(0).max(max);
const rules = z.object({
  overheadPct: pct(500),
  profitPct: pct(1000),
  floorPct: pct(500),
  marketFlagPct: pct(500),
  minMarginPct: pct(95).nullable(),
  unitTiers: z
    .array(z.object({ under: z.number().min(1).max(1e9).nullable(), step: z.number().min(1).max(1e6) }))
    .min(1)
    .max(6),
  roundTotalTo: z.number().min(0).max(1e6),
  urgentPct: pct(500),
  designMin: z.number().min(0).max(1e8),
  quoteValidDays: z.number().int().min(1).max(90),
  depositPct: pct(100),
  fullUpfrontUnder: z.number().min(0).max(1e10),
});

async function handlePOST(req) {
  const b = await readJson(req);
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const me = g.staff;

  if (b?.action === "item.save") {
    // The app sends the form as typed (`form`); the website sends the stored shape (`item`).
    const p = item.safeParse(b.form && typeof b.form === "object" ? asItem(b.form) : b.item);
    if (!p.success) return bad("Check the product details.");
    if (!can(me, "quotes:pricing", p.data.division)) return bad("You cannot set prices for this division.", 403);
    const data = { ...p.data, updatedAt: FieldValue.serverTimestamp(), updatedBy: me.name || me.email };
    let id = b.id ? String(b.id) : null;
    if (id) {
      const cur = await db().collection("priceItems").doc(id).get();
      if (!cur.exists) return bad("Product not found", 404);
      if (!can(me, "quotes:pricing", cur.data().division)) return bad("You cannot edit this product.", 403);
      await cur.ref.update(data);
    } else
      id = (
        await db()
          .collection("priceItems")
          .add({ ...data, createdAt: FieldValue.serverTimestamp() })
      ).id;
    await audit(me, "pricing.save", { id, label: p.data.name }, { division: p.data.division });
    return json({ ok: true, id });
  }
  if (b?.action === "item.delete") {
    const cur = await db()
      .collection("priceItems")
      .doc(String(b.id || ""))
      .get();
    if (!cur.exists) return bad("Product not found", 404);
    if (!can(me, "quotes:pricing", cur.data().division)) return bad("You cannot delete this product.", 403);
    await cur.ref.delete();
    await audit(me, "pricing.delete", { id: cur.id, label: cur.data().name });
    return json({ ok: true });
  }
  if (b?.action === "rules.save") {
    // The pricing rules are the directors' to set: a director, or whoever holds business settings when no director exists yet.
    if (!(me.director === true || can(me, "settings:business")))
      return bad("Only a director can change the pricing rules.", 403);
    const p = rules.safeParse(b.rulesForm && typeof b.rulesForm === "object" ? rulesFromForm(b.rulesForm) : b.rules);
    if (!p.success) return bad("Check the pricing rules.");
    await db().collection("settings").doc("main").set({ pricingRules: p.data }, { merge: true });
    forget("settings");
    await audit(me, "pricing.rules", { label: "Pricing rules" }, p.data);
    return json({ ok: true });
  }
  return bad("Unknown action");
}
export const POST = handlePOST;
