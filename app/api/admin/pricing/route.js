import { z } from "zod";
import { db, FieldValue, snap } from "@/lib/firebase-admin";
import { json, bad, readJson, staffGuard } from "@/lib/api";
import { can } from "@/lib/rbac";
import { DIVISION_CODES } from "@/lib/constants";
import { audit } from "@/lib/audit";
import { forget } from "@/lib/memo";
import { getServices } from "@/lib/content";
import { ourPicture } from "@/lib/public-picture";
import { refreshPublicSite } from "@/lib/site-cache";
import { MAX_PICTURES, RULES, asItem, itemProblem } from "@/lib/core/pricing-form.js";

const money = z.number().min(0).max(1e10);
const item = z.object({
  name: z.string().min(2).max(120),
  division: z.string().refine((d) => d in DIVISION_CODES && d !== "group"),
  sold: z.enum(["number", "size"]),
  cost: money.nullable(),
  prices: z
    .array(z.object({ from: z.number().int().min(1).max(1e7), each: money }))
    .min(1)
    .max(10),
  options: z.array(z.object({ label: z.string().min(1).max(80), price: money })).max(20),
  online: z.boolean(),
  group: z.string().max(120),
  images: z.array(z.string().refine(ourPicture)).max(MAX_PICTURES),
});
// Any of the rules; what is not sent stays as it was.
const rules = z
  .object(
    Object.fromEntries(
      RULES.flatMap(([, rows]) => rows).map((r) => {
        const v = z
          .number()
          .min(r.min || 0)
          .max(r.max);
        return [r.key, r.kind === "days" ? v.int() : v];
      })
    )
  )
  .partial();
/** An app older than 29 Dec 2026 sends costs and percentages. */
const OLD_APP = "Update the app to change prices.";

async function handlePOST(req) {
  const b = await readJson(req);
  const g = await staffGuard(null);
  if (g.error) return g.error;
  const me = g.staff;

  if (b?.action === "item.save") {
    // `item` is the form as typed; the website and the app send the same.
    if (!b.item || typeof b.item !== "object") return bad(OLD_APP, 409);
    const typed = asItem(b.item),
      // Apps from before January 2027 know nothing about groups and pictures: what is saved stays.
      knows = "group" in b.item && "images" in b.item,
      groups = knows ? (await getServices()).filter((s) => s.division === typed.division && s.division !== "aid") : [],
      wrong = itemProblem(typed, groups);
    if (wrong) return bad(wrong);
    const p = item.safeParse(typed);
    if (!p.success) return bad("Check the item's name and prices.");
    if (!can(me, "quotes:pricing", p.data.division)) return bad("You cannot set prices for this division.", 403);
    const data = { ...p.data, updatedAt: FieldValue.serverTimestamp(), updatedBy: me.name || me.email };
    let id = b.id ? String(b.id) : null;
    if (id) {
      const cur = await db().collection("priceItems").doc(id).get();
      if (!cur.exists) return bad("Item not found", 404);
      if (!can(me, "quotes:pricing", cur.data().division)) return bad("You cannot change this item.", 403);
      // Written whole, so an item from the old price list leaves its costs and percentages behind.
      if (!knows) Object.assign(data, { group: cur.data().group || "", images: cur.data().images || [] });
      await cur.ref.set({ ...data, createdAt: cur.data().createdAt || null });
    } else
      id = (
        await db()
          .collection("priceItems")
          .add({ ...data, createdAt: FieldValue.serverTimestamp() })
      ).id;
    refreshPublicSite();
    await audit(me, "pricing.save", { id, label: p.data.name }, { division: p.data.division });
    return json({ ok: true, id });
  }
  if (b?.action === "item.delete") {
    const cur = await db()
      .collection("priceItems")
      .doc(String(b.id || ""))
      .get();
    if (!cur.exists) return bad("Item not found", 404);
    if (!can(me, "quotes:pricing", cur.data().division)) return bad("You cannot remove this item.", 403);
    await cur.ref.delete();
    refreshPublicSite();
    await audit(me, "pricing.delete", { id: cur.id, label: cur.data().name });
    return json({ ok: true });
  }
  if (b?.action === "rules.save") {
    // The pricing rules are the directors' to set: a director, or whoever holds business settings when no director exists yet.
    if (!(me.director === true || can(me, "settings:business")))
      return bad("Only a director can change the price rules.", 403);
    if (!b.rules || typeof b.rules !== "object") return bad(OLD_APP, 409);
    const p = rules.safeParse(b.rules);
    if (!p.success || !Object.keys(p.data).length) return bad("Check the number.");
    await db().collection("settings").doc("main").set({ pricingRules: p.data }, { merge: true });
    forget("settings");
    await audit(me, "pricing.rules", { label: "Pricing rules" }, p.data);
    return json({ ok: true });
  }
  return bad("Unknown action");
}
export const POST = handlePOST;
