import { json, bad, staffGuard } from "@/lib/api";
import { loadInventory } from "@/lib/inventory-page";
import { fmtDate } from "@/lib/format";

export const dynamic = "force-dynamic";

/** Stock and suppliers for the app: the same data as the website page, with purchase dates written out. */
export async function GET() {
  const g = await staffGuard("inventory:view");
  if (g.error) return g.error;
  const v = await loadInventory(g.staff);
  if (v.denied) return bad("You do not have access to this.", 403);
  if (v.off) return bad("This module is switched off.", 404);
  return json({ ...v, purchases: v.purchases.map((p) => ({ ...p, when: p.createdMs ? fmtDate(p.createdMs) : "" })) });
}
