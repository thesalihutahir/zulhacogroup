import { json, bad, readJson, staffGuard, limited } from "@/lib/api";
import { can } from "@/lib/rbac";
import { orderForCode, handoverCard } from "@/lib/counter";
import { readCode } from "@/lib/core/counter.js";

/** Find the job behind a scanned or typed code. Handing it over is a separate step (orders/[id], action "close"). */
export async function POST(req) {
  const g = await staffGuard(null);
  if (g.error) return g.error;
  if (await limited(req, "handover", 40)) return bad("Too many tries. Wait a minute.", 429);
  const c = readCode((await readJson(req))?.code);
  if (!c || !["", "o", "r"].includes(c.kind))
    return bad("That is not a collection code. It has 8 letters and numbers, printed on the receipt.");
  const o = await orderForCode(c);
  const may = o && (can(g.staff, "orders:handover", o.division) || can(g.staff, "orders:edit", o.division));
  if (!may) return bad("No job matches that code. Check it and try again.", 404);
  return json({ ok: true, job: { ...handoverCard(o), code: c.sig, receipt: c.kind === "r" ? c.key : null } });
}
