import { z } from "zod";
import { json, bad, readJson, staffGuard, staffGuardAny } from "@/lib/api";
import { audit } from "@/lib/audit";
import { saveCount, sortCount } from "@/lib/cash";

const count = z.object({
  counted: z.number().min(0).max(1e9),
  reason: z.string().max(300).optional().default(""),
});
const sorted = z.object({ id: z.string().min(5).max(60), answer: z.string().trim().min(3).max(300) });

/** Save a count of the cash box, or (Finance) say what a difference was. */
export async function POST(req) {
  const b = await readJson(req);
  if (b?.action === "sorted") {
    const g = await staffGuard("finance:cash");
    if (g.error) return g.error;
    const p = sorted.safeParse(b);
    if (!p.success) return bad("Write what the difference was.");
    try {
      await sortCount({ staff: g.staff, ...p.data });
    } catch (e) {
      return bad(e.message);
    }
    await audit(g.staff, "cash.sorted", { id: p.data.id }, { answer: p.data.answer });
    return json({ ok: true });
  }
  const g = await staffGuardAny(["payments:take", "finance:cash"]);
  if (g.error) return g.error;
  const p = count.safeParse(b);
  if (!p.success) return bad("Write how much cash you counted.");
  try {
    const r = await saveCount({ staff: g.staff, ...p.data });
    await audit(g.staff, "cash.count", { id: r.id }, { counted: p.data.counted, diff: r.diff });
    return json({ ok: true, ...r });
  } catch (e) {
    return bad(e.message);
  }
}
